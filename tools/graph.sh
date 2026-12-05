#!/bin/bash
# Graphe du code pour un assistant IA : graphify (analyse AST locale, aucune clé
# d'API, aucun coût) + les liens G.Module.fonction() que graphify ne voit pas
# (tools/codemap.js --graph). Résultat dans graphify-out/ (ignoré par git).
#   tools/graph.sh          reconstruit le graphe (quelques secondes)
#   tools/graph.sh --hook   installe un hook git post-commit qui le reconstruit
#                           en arrière-plan après chaque commit
# Installer graphify (une fois, dans WSL) : uv tool install graphifyy
set -e
cd "$(dirname "$0")/.."

if [ "$1" = "--hook" ]; then
  hook=.git/hooks/post-commit
  cat > "$hook" <<'EOF'
#!/bin/sh
# Reconstruit graphify-out/ après chaque commit (tools/graph.sh), sans bloquer git.
command -v graphify >/dev/null 2>&1 && (nohup tools/graph.sh >/dev/null 2>&1 &)
exit 0
EOF
  chmod +x "$hook"
  echo "hook installé : $hook"
  exit 0
fi

command -v graphify >/dev/null || { echo "graphify absent : uv tool install graphifyy"; exit 1; }
if [ -f graphify-out/graph.json ]; then
  graphify update . --force --no-cluster >/dev/null
else
  graphify extract . --code-only --no-cluster >/dev/null
fi
node tools/codemap.js --graph
# Un fichier de noms (même vide) fait nommer les communautés d'après leur nœud
# central, sans appel à un LLM, au lieu de « Community 12 ».
[ -f graphify-out/.graphify_labels.json ] || echo '{}' > graphify-out/.graphify_labels.json
graphify cluster-only . --no-label >/dev/null 2>&1
echo "graphe : graphify-out/graph.json, rapport : graphify-out/GRAPH_REPORT.md, vue : graphify-out/graph.html"
