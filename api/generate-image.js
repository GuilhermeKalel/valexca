const SCENARIO_PROMPTS = {
  valeska:
    'a refined luxury perfume studio pedestal in soft blush pink (#FDE4EE) and cream silk fabric, subtle floating rose petals, gentle warm studio key light, soft bokeh background with delicate burgundy (#9B1D56) and sage green (#95BD99) botanical accents',
  marmore:
    'an elegant polished white Carrara marble pedestal with delicate brushed gold trim, soft warm sunlight shadows, refined minimalist luxury cosmetics photography backdrop',
  botanico:
    'a fresh serene botanical studio scene with soft sage green (#95BD99) eucalyptus leaves, smooth cream stone plinth, airy pastel pink glow, natural diffused daylight',
  presente:
    'an upscale gift boutique studio setting with soft blush satin ribbons, blurred luxury gift boxes in pastel pink and deep berry wine (#9B1D56) in the soft-focus background, warm glowing studio lighting'
};

function buildPrompt(productName, scenarioKey, format) {
  const sceneDesc = SCENARIO_PROMPTS[scenarioKey] || SCENARIO_PROMPTS.valeska;
  const framing =
    format === '9:16'
      ? 'vertical portrait composition with clean breathing room at the top and bottom'
      : format === '4:5'
      ? 'slightly vertical 4:5 editorial composition with clean margins around the product'
      : 'balanced square 1:1 studio composition centered cleanly';

  return [
    'Professional commercial product photography editing.',
    `Take the EXACT real product shown in the uploaded image${productName ? ` (${productName})` : ''}.`,
    'CRITICAL RULES:',
    '1. Preserve the exact product bottle, box, packaging, label text, brand logo, colors, shape, and proportions from the original photo with 100% fidelity. Do NOT alter, misspell, distort, or replace the product.',
    `2. Remove the original cluttered background and place the real product naturally onto ${sceneDesc}.`,
    '3. Add realistic contact shadows, soft studio reflections, and natural lighting harmonization so the product looks photographed in a high-end studio.',
    `4. Use a ${framing}.`,
    '5. Do NOT add any promotional text, price tags, watermarks, logos, or words onto the image - only pure clean product photography.'
  ].join(' ');
}

function extractImageFromResponse(data) {
  const candidates = data && Array.isArray(data.candidates) ? data.candidates : [];
  for (const cand of candidates) {
    const parts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
    for (const part of parts) {
      const inline = part.inlineData || part.inline_data;
      if (inline && inline.data) {
        return {
          imageBase64: inline.data,
          mimeType: inline.mimeType || inline.mime_type || 'image/png'
        };
      }
    }
  }
  return null;
}

function getEndpointConfig(provider, model, apiKey) {
  const encodedModel = encodeURIComponent(model);
  if (provider === 'vertex-v1') {
    return {
      url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodedModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
      headers: { 'Content-Type': 'application/json' }
    };
  }
  if (provider === 'vertex-beta') {
    return {
      url: `https://aiplatform.googleapis.com/v1beta1/publishers/google/models/${encodedModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
      headers: { 'Content-Type': 'application/json' }
    };
  }
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodedModel}:generateContent`,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    }
  };
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Metodo nao permitido. Use POST.' });
    }

    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(503).json({
        error: 'Chave GEMINI_API_KEY nao configurada na Vercel.',
        code: 'MISSING_API_KEY'
      });
    }

    let body = req.body;
    if (typeof body === 'string') {
      body = JSON.parse(body);
    }
    if (!body || typeof body !== 'object') {
      body = {};
    }

    const { imageBase64, mimeType, productName, scenario, format } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Imagem do produto nao enviada.' });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    const prompt = buildPrompt(productName || '', scenario || 'valeska', format || '9:16');

    const candidateModels = [
      process.env.GEMINI_IMAGE_MODEL,
      'gemini-2.5-flash-image',
      'gemini-2.5-flash-image-preview',
      'gemini-3.1-flash-image-preview',
      'gemini-2.0-flash-preview-image-generation'
    ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

    const isVertexKey = apiKey.startsWith('AQ.');
    const providers = isVertexKey ? ['vertex-v1', 'vertex-beta'] : ['aistudio'];

    const payload = {
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: cleanBase64
              }
            }
          ]
        }
      ],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE']
      }
    };

    const attemptErrors = [];

    for (const provider of providers) {
      for (const model of candidateModels) {
        const { url, headers } = getEndpointConfig(provider, model, apiKey);

        let response;
        try {
          response = await fetchWithTimeout(
            url,
            {
              method: 'POST',
              headers,
              body: JSON.stringify(payload)
            },
            25000
          );
        } catch (netErr) {
          attemptErrors.push(`${provider}/${model}: ${netErr.message || 'timeout'}`);
          continue;
        }

        const rawText = await response.text();
        let data = {};
        try {
          data = JSON.parse(rawText);
        } catch (e) {
          data = {};
        }

        if (!response.ok) {
          const msg = (data && data.error && data.error.message) || rawText.slice(0, 140) || `HTTP ${response.status}`;
          attemptErrors.push(`${provider}/${model} (${response.status}): ${msg}`);
          if (response.status === 401 || response.status === 403) {
            break;
          }
          continue;
        }

        const extracted = extractImageFromResponse(data);
        if (extracted) {
          return res.status(200).json({
            imageBase64: extracted.imageBase64,
            mimeType: extracted.mimeType,
            model,
            provider
          });
        }

        attemptErrors.push(`${provider}/${model}: respondeu sem imagem.`);
      }
    }

    return res.status(502).json({
      error: attemptErrors.slice(0, 3).join(' | ') || 'Nao foi possivel gerar a imagem com IA.',
      code: 'AI_IMAGE_FAILED'
    });
  } catch (err) {
    return res.status(500).json({
      error: (err && err.message) ? err.message : 'Erro interno ao processar imagem.',
      code: 'INTERNAL_ERROR'
    });
  }
};
