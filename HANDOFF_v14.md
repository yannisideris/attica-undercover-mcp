# Handoff: Attica Undercover v14 (για νέο session)

Συνέχεια δουλειάς από cloud session της 6/12/2026. Διάβασε όλο το αρχείο πριν κάνεις οτιδήποτε.

## Τι θέλει ο Γιάννης

- Το v13 (`/mcp-v13`) με τον "mission generator" (προγραμμένα dossiers, ~15 variants ανά αποστολή, local facts) βγαίνει
  **stiff / contrived**. Είχε λυθεί έτσι (κυρίως με ChatGPT) πριν υπάρχει MCP και κρυφό state.
- Οι καλύτερες στιγμές του παιχνιδιού ήταν στο εντελώς αυτοσχεδιαστικό ChatGPT 4.0 (custom GPT): φαντασία,
  ζωντανοί διάλογοι, immersion, "crunchy" partides.
- Στόχος: **ελευθερία στον GM (LLM) ξανά, αλλά με καλοφτιαγμένο αόρατο plan**: clocks, friction, αρχιτεκτονική,
  που σχεδιάζεται στην αρχή της αποστολής μέσω MCP. Θέλει "jewels" συγχρονικότητας και momentum.
- **Κρατάμε:** την κλήρωση των 3 αποστολών, τα public descriptions (72 αποστολές), χαρακτήρες και κανόνες
  (stats, modifiers, d20, ρυθμός). Αυτά δουλεύουν πολύ καλά και έχουν ξεχωριστό "feel" σε ChatGPT και Gemini.
- **Πετάμε:** τα variants και τις υποπεριπτώσεις των dossiers.
- **Τελικό deploy:** η νέα έκδοση αντικαθιστά **σιωπηλά** το `/mcp-v13`, **ίδιο link και ίδιο όνομα**
  (https://attica-undercover-mcp.onrender.com/mcp-v13). Μόνο αφού επιβεβαιωθεί ότι είναι σε καλό επίπεδο.
- **Δοκιμές:** στο κανονικό **Gemini web app** (browser, Developer mode, MCP connector), μοντέλο **Gemini Neon,
  thinking Medium**. Εκεί παίζει ο ίδιος ο Γιάννης. Το νέο session πρέπει να παίξει κι αυτό κανονικά εκεί, ως παίκτης,
  και να κρίνει αποτέλεσμα και feel. Με Neon Medium βγαίνει η σωστή φόρμα στους χαρακτήρες (stats ήδη στο πρώτο μήνυμα)
  και σωστό beat στις περιγραφές.
- Θέλει να κρατήσει τη σημερινή v13 για rollback ή σύγκριση.

## Τι έγινε

- **Archive της σημερινής v13:** branch `archive/v13` (το push tag μπλοκαρίστηκε). Zip:
  https://github.com/yannisideris/attica-undercover-mcp/archive/refs/heads/archive/v13.zip
- **v14 στο branch `v14-redesign`** (όχι στο main, δεν έχει γίνει deploy):
  - `server/generator_v14.js`: κανόνες = v12.2 core rules με στοχευμένα edits (όπως έκανε το v13) + νέα ενότητα
    `LIVE_WORLD_V14` (σχεδιασμός αποστολής από τον GM, ελευθερία με commit-before-reveal, clocks, momentum).
    Casting seeds και κλήρωση τριάδας (3 διαφορετικές κατηγορίες) ίδια με v13.
    **Design seed decks** (undercurrent / pressure / when+season / wildcard), κληρώνονται ανά αποστολή και
    κωδικοποιούνται στο stateless `MISSION KEY` (`AU14-...`). Περίπου 1/4 των undercurrents είναι "κανένα twist".
  - `server/server_v14.js`: tools `start_attica_undercover`, `open_mission` (brief + seeds),
    `seal_mission_plan` (TRUTH / GROUND / CAST / LEVERAGE / TURN / OUTCOMES + clocks ως γραμμές
    `Name | segments | τι γίνεται όταν γεμίσει`), `world_tick` (κίνηση clocks, καταγραφή, νέο clock, ειδοποίηση
    CLOCK FULL, υπενθύμιση αν τα clocks μείνουν ακίνητα 3 beats), `hidden_roll` (ο server ρίχνει το d20, το DC
    δηλώνεται πρώτα), `read_mission_state`.
  - `server/state-store.js`: v14 runs στο ίδιο JSON, κλειδί `v14`.
  - `server/server.js`: route **`/mcp-v14`** (προσωρινό test URL). `/mcp` (v12.2) και `/mcp-v13` αμετάβλητα.
    Admin: `/admin/runs?v=14`.
  - `server/test-v14.js`: 500 παιχνίδια, όλα περνάνε (και `node server/test-v13.js` και `npm test`).
  - Αρχικό prompt: ~16,5k χαρακτήρες (v13: ~19,7k).

## Ευρήματα από δοκιμές (Gemini 3 Flash μέσω API, όχι Neon)

1. **Ο GM σέρβιρε τις εισόδους του plan σαν αριθμημένο μενού** ("έχεις 4 επιλογές: πύλη, σωλήνας, ράμπα, σκάλα"),
   δηλαδή αποκάλυπτε τον χάρτη. Ο Γιάννης το βρίσκει πολύ άσχημο. **Προστέθηκε κανόνας** ("The plan is not a menu..."),
   αλλά **δεν έχει επιβεβαιωθεί** ακόμα. Προτεραιότητα #1 στις δοκιμές με Neon.
2. Ο GM δεχόταν ζαριές που δεν είχε ζητήσει. Προστέθηκε κανόνας.
3. Ο GM "έκαψε" το TURN (twist) ήδη στη 2η σκηνή. Προστέθηκε κανόνας για αργό ξετύλιγμα του plan.
4. Θετικά: ωραίο plan από seeds (καθαρίστρια = πραγματικό αφεντικό, απεργία ΜΜΜ, σκύλος "Αράπης"), σωστή χρήση
   world_tick και clocks, καλοί διάλογοι.
5. Το δωρεάν Gemini API key έχει όριο 0 για Neon/Pro και χαμηλό για Flash, οπότε οι αυτόματες δοκιμές περιορίζονται.

## Επόμενα βήματα

1. Merge (ή deploy) του `v14-redesign` ώστε το **`/mcp-v14`** να ανέβει στο Render **χωρίς** να αλλάξει το
   `/mcp-v13`. Ρώτα τον Γιάννη πριν κάνεις push στο main, γιατί το Render κάνει deploy από εκεί.
2. Στο Gemini web app (Neon, thinking Medium, Developer mode): πρόσθεσε connector με το `/mcp-v14` και παίξε
   2-3 partides ως παίκτης. Κρίνε:
   - όχι μενού επιλογών, όχι αποκάλυψη του plan·
   - αν γεμίζουν τα clocks και φτάνουν οι συνέπειες μέσω ιχνών·
   - momentum (ο κόσμος κινείται) και ελευθερία με συνέπεια·
   - φόρμα χαρακτήρων, beat, γλώσσα (ελληνικά).
3. Βελτίωσε τους κανόνες με βάση τα παραπάνω και ξαναδοκίμασε.
4. Όταν ο Γιάννης εγκρίνει: στο `server/server.js`, το `/mcp-v13` → `createAtticaServerV14`, η παλιά v13 σε
   `/mcp-v13-classic` για rollback, και αφαίρεση του `/mcp-v14`. Ενημέρωση README/CHANGES. Push στο main →
   Render deploy. Το όνομα του server ("attica-undercover") μένει ίδιο.
