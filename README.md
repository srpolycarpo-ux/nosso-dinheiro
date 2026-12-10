# Nosso Dinheiro

Controle financeiro para casais. HTML, CSS e JavaScript puro (sem build obrigatório), banco no Supabase, site no GitHub Pages.

- `app/` – o site que vai ao ar (index.html, app.js, styles.css, config.js, sw.js, manifest.json, icons/, vendor/)
- `1-banco-de-dados.sql` – rode no SQL Editor do Supabase (pode rodar de novo sem problema)
- `codigo-fonte/` – arquivos de origem; `bash codigo-fonte/build.sh` gera `app/app.js`
- Testes dos cálculos: `cd codigo-fonte && node --test`

Segurança: o `config.js` usa só a **Publishable key** (pública por natureza). Os dados são protegidos pelas regras RLS do banco: só os dois membros do espaço enxergam os dados; lançamentos "privados" só quem criou vê. Nunca coloque a Secret key no app.
