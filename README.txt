# BTX Vault — Organizador Premium (PWA)
Tema preto com botões verdes, offline-first (IndexedDB), com backup/restore e relatórios.

## Abrir no computador (recomendado)
1) Extraia o ZIP.
2) Abra a pasta no VS Code.
3) Rode um servidor local:
   - Live Server (Go Live)
   - ou: python -m http.server 8080
4) Acesse: http://localhost:8080

## Instalar como PWA
No Chrome/Edge: menu ⋮ → Instalar app.

## PDF real dentro do app (opcional)
Coloque `html2pdf.bundle.min.js` em `/vendor` e descomente no `index.html`.
Sem isso, o app baixa relatório em HTML A4 (você imprime em PDF no PC).

## Backup
Botão Backup baixa um .json com tudo.
Botão Restaurar importa o .json.
