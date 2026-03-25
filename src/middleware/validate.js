'use strict';

const SUPPORTED_LANGUAGES = ['js', 'javascript', 'python', 'terminal'];

function validateExecRequest(req, res, next) {
  const { language, code } = req.body;

  if (!language) {
    return res.status(400).json({ error: '"language" field is required' });
  }
  if (!SUPPORTED_LANGUAGES.includes(language.toLowerCase())) {
    return res.status(400).json({
      error: `Unsupported language "${language}". Supported: ${SUPPORTED_LANGUAGES.join(', ')}`
    });
  }
  if (!code || typeof code !== 'string' || code.trim() === '') {
    return res.status(400).json({ error: '"code" field is required and must be a non-empty string' });
  }

  next();
}

module.exports = { validateExecRequest };
