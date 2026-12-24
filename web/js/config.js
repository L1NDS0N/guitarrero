// Endereços que mudam conforme o deploy.
export const REPO = 'L1NDS0N/guitarrero';
export const ROM = {
  api: `https://api.github.com/repos/${REPO}/releases/latest`,   // lista os arquivos da última versão
  page: `https://github.com/${REPO}/releases/latest`,            // plano B, se a API não responder
  extra: [],                                                     // outros discos: {name, url, size}
};
export const DATA = 'data/';                                     // catálogo e notas
export const AUDIO = '';                                         // prefixo do áudio (CDN, se houver)
export const LYRICS = 'https://lrclib.net';            // letras sincronizadas, API aberta
