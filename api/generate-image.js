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
    `Professional commercial product photography editing.`,
    `Take the EXACT real product shown in the uploaded image${productName ? ` (${productName})` : ''}.`,
    `CRITICAL RULES:`,
    `1. Preserve the exact product bottle, box, packaging, label text, brand logo, colors, shape, and proportions from the original photo with 100% fidelity. Do NOT alter, misspell, distort, or replace the product.`,
    `2. Remove the original cluttered background and place the real product naturally onto ${sceneDesc}.`,
    `3. Add realistic contact shadows, soft studio reflections, and natural lighting harmonization so the product looks photographed in a high-end studio.`,
    `4. Use a ${framing}.`,
    `5. Do NOT add any promotional text, price tags, watermarks, logos, or words onto the image — only pure clean product photography.`
  ].join(' ');
}

function extractImageFromGeminiResponse(data) {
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
  if (provider === 'vertex') {
    return {
      url: `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodedModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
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

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método não permitido. Use POST.' });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({
      error: 'Chave GEMINI_API_KEY não configurada na Vercel.',
      code: 'MISSING_API_KEY'
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { imageBase64, mimeType, productName, scenario, format } = body;

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Imagem do produto não enviada.' });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    const prompt = buildPrompt(productName || '', scenario || 'valeska', format || '9:16');

    const candidateModels = [
      process.env.GEMINI_IMAGE_MODEL,
      'gemini-2.5-flash-image',
      'gemini-3.1-flash-image-preview',
      'gemini-2.5-flash-image-preview',
      'gemini-2.0-flash-preview-image-generation'
    ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

    const providers = apiKey.startsWith('AQ.') ? ['vertex', 'aistudio'] : ['aistudio', 'vertex'];
    let lastError = 'Não foi possível gerar a imagem com IA.';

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

    for (const provider of providers) {
      for (const model of candidateModels) {
        const { url, headers } = getEndpointConfig(provider, model, apiKey);

        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload)
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          const msg = (data && data.error && data.error.message) || `Erro HTTP ${response.status}`;
          lastError = `${provider}/${model}: ${msg}`;
          if (response.status === 401 || response.status === 403) {
            break;
          }
          if (response.status === 404 || response.status === 400 || response.status === 429) {
            continue;
          }
          break;
        }

        const extracted = extractImageFromGeminiResponse(data);
        if (extracted) {
          return res.status(200).json({
            imageBase64: extracted.imageBase64,
            mimeType: extracted.mimeType,
            model,
            provider
          });
        }

        lastError = `${provider}/${model}: resposta sem imagem gerada.`;
      }
    }

    return res.status(502).json({
      error: lastError,
      code: 'AI_IMAGE_FAILED'
    });
  } catch (err) {
    return res.status(500).json({
      error: err && err.message ? err.message : 'Erro interno ao processar imagem.',
      code: 'INTERNAL_ERROR'
    });
  }
};
