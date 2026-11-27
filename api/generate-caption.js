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
    const {
      productName = 'Produto Especial',
      originalPrice = '',
      promoPrice = '',
      discountPercent = 0,
      badgeText = '',
      storeAddress = 'Rua Laguna, nº 400, Bairro Aeroporto, loja 3, próximo ao Colégio Celebridades',
      instagramHandle = '@valeskaperfumesmimos',
      whatsappNumber = ''
    } = body;

    const prompt = [
      'Você é a social media da loja "Valeska Perfumes & Mimos" (uma loja acolhedora e elegante de perfumaria, cosméticos e presentes).',
      'Escreva uma legenda curta, carinhosa e persuasiva em português do Brasil pronta para postar no Instagram e WhatsApp.',
      `Produto: ${productName}`,
      originalPrice ? `Preço original (DE): ${originalPrice}` : '',
      promoPrice ? `Preço promocional (POR): ${promoPrice}` : '',
      discountPercent > 0 ? `Desconto: ${discountPercent}% OFF` : '',
      badgeText ? `Campanha/Selo: ${badgeText}` : '',
      `Instagram: ${instagramHandle}`,
      storeAddress ? `Endereço da loja: ${storeAddress}` : '',
      whatsappNumber ? `WhatsApp: ${whatsappNumber}` : '',
      'Regras:',
      '- Use emojis com bom gosto (sem exagerar).',
      '- Destaque claramente o preço DE e POR.',
      '- Inclua chamada para ação convidando para chamar no Direct/WhatsApp ou visitar a loja.',
      '- Termine com 4 a 6 hashtags relevantes (incluindo #ValeskaPerfumesEMimos).',
      '- Retorne APENAS o texto final da legenda, sem explicações ou aspas.'
    ].filter(Boolean).join('\n');

    const candidateModels = [
      process.env.GEMINI_TEXT_MODEL,
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-2.0-flash'
    ].filter((m, idx, arr) => Boolean(m) && arr.indexOf(m) === idx);

    const providers = apiKey.startsWith('AQ.') ? ['vertex', 'aistudio'] : ['aistudio', 'vertex'];
    let lastError = 'Não foi possível gerar a legenda.';

    const payload = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.8,
        maxOutputTokens: 450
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

        const parts =
          data &&
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts;

        const text = Array.isArray(parts)
          ? parts.map((p) => p.text || '').join('').trim()
          : '';

        if (text) {
          return res.status(200).json({ caption: text, model, provider });
        }
      }
    }

    return res.status(502).json({ error: lastError, code: 'AI_CAPTION_FAILED' });
  } catch (err) {
    return res.status(500).json({
      error: err && err.message ? err.message : 'Erro interno ao gerar legenda.',
      code: 'INTERNAL_ERROR'
    });
  }
};
