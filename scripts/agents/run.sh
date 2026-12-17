#!/bin/zsh
# Point d'entrée unique des agents de New Valkyria (tâches programmées de l'app Claude sur le Mac de JP).
# Une seule autorisation « Toujours autoriser » pour cette commande couvre tous les agents :
#   scripts/agents/run.sh brief nv-agent-scenariste
#   scripts/agents/run.sh scenariste - <<'JSON' … JSON
# Voir scripts/agents/agent.ts pour la liste des commandes. Rien ici ne publie ni n'envoie.
cd "${0:A:h}/../.." || exit 1
export PATH="$HOME/.local/node/bin:$PATH"
exec npx tsx --conditions=react-server scripts/agents/agent.ts "$@"
