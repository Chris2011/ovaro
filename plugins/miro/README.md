# Miro boards

Shows a Miro board as a tab of a project, so plan and whiteboard are in one place.

1. Open a project, click **+** next to its tabs and add **Miro board**.
2. Paste the link of the board (in Miro: **Share › Copy board link**; the embed code works too).

The board is live: what others draw shows at once. Everyone in the project sees the tab; Miro decides who may open or
change the board and asks them to sign in when it needs to. Ovaro keeps only the link (a setting of the tab, in the
workspace) and no Miro account or token. Opening the tab loads a page of miro.com.

Boards are shown, not turned into tasks. Code: `board.ts` (links), `MiroView.vue` (the tab).
