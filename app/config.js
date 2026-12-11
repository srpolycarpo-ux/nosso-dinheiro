// Configuração do Supabase. Use SOMENTE a Publishable key (pode ficar pública).
// NUNCA coloque aqui a Secret key / service_role.
window.APP_CONFIG = {
  SUPABASE_URL: 'https://vbmvdtuqtcypazsczoux.supabase.co',
  SUPABASE_KEY: 'sb_publishable_IDGi9-ytizoV2qtUvmNsEQ_rNblh-6D',
  // Limites do plano do Supabase (grátis: 500 MB de banco e 1 GB de arquivos).
  // Se mudar de plano, ajuste aqui (Pro: 8000 e 100000).
  LIMITE_BANCO_MB: 500,
  LIMITE_ARQUIVOS_MB: 1024,
};
