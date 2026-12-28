# dnd-site

A website for running a D&D campaign: session notes, world maps with markers, character sheets with click-to-roll dice, and battle maps.

**This repository is public.** Only made-up sample content belongs here. Real campaign notes, maps and secrets must never be committed.

## What works

- **Notes:** session notes and lore pages in Markdown, subnotes under a main note, search, and DM-only pages and sections.
- **Links:** type `[[` in any text to pick a note, NPC, monster, item, character, map, marker or battle map. Each page lists what links to it. Players only get links to pages they can see.
- **NPCs:** a page for each person with role, place, attitude, status, portrait and DM-only secrets.
- **Monsters:** stat blocks with click-to-roll attacks, saves and checks. Players never receive the DM's own stat blocks. 330 official monsters are built in and can be copied and changed. Add one to a battle map and its token gets its size, hit points and picture.
- **Items:** a builder for magic items, potions and gear, with a button that puts an item on a character sheet.
- **World maps:** upload a picture, place and drag markers, write notes on them, link them to pages or other maps, and choose who sees each one.
- **Characters:** fifth edition sheets with rolls for checks, saves, attacks and damage, plus hit points, death saves, spell slots and inventory.
- **D&D Beyond import:** reads the PDF that D&D Beyond exports. The file is read in the browser.
- **Battle maps:** grid, tokens, turn order, conditions, distance measuring, fog and full screen. A size such as `30x20` in the file name sets the grid.
- **Importing monsters:** the DM can paste stat blocks or pick files (Markdown, text, JSON, or notes with Obsidian Fantasy Statblocks) under Monsters > Import. They are read in the browser and start hidden from players.
- **Dice:** a shared roll log, advantage and disadvantage, criticals, and hidden DM rolls.

## Accounts and data

Sign-in and shared data use Firebase (Authentication and Firestore, on the free plan). The first person to sign in on a new site becomes the DM. Players join with the invite link under Settings.

- `firestore.rules` decides who can read and write what. The database refuses to send DM-only content to players. After changing the file, publish it in the Firebase console under Firestore Database > Rules.
- The Firebase config in `src/lib/firebase.ts` is public by design. It is not a password.
- A picture can be up to 35 MB when it is uploaded. Pictures are shrunk to about 4 MB and stored in Firestore in pieces, because Cloud Storage needs a paid plan. The free plan holds 1 GB in all.
- Tokens that are shared but covered by fog are hidden on the page only. Keep a token DM only until players should know about it.
- "Look around a sample campaign" works without an account and saves in that browser only.

## Run it

```sh
npm install
npm run dev         # local site
npm test            # tests
npm run test:rules  # database rules; needs the Firestore emulator on port 8080
npm run build       # type check and build into dist/
```

`VITE_EMULATOR=1` points the site at local Firebase emulators, and `VITE_SAMPLE_ONLY=1` builds a preview without accounts.

## Publishing

Every push to `main` runs the tests and publishes to GitHub Pages. This needs Settings > Pages > Source set to "GitHub Actions" once, and the site's address added in Firebase under Authentication > Settings > Authorized domains.

## How it is put together

- `src/lib/store.ts` holds all data. Storage sits behind the `Backend` interface: this browser for the sample, Firestore for the real campaign.
- `src/lib/access.ts` decides who can see and edit what. `firestore.rules` enforces the same thing in the database.
- DM-only details are separate `secrets` documents, so a database can withhold them entirely.
- `src/lib/seed.ts` is the sample campaign.

## Credits

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

This is an unofficial fan project and is not affiliated with Wizards of the Coast or D&D Beyond. Fonts are Grenze Gotisch and Alegreya Sans, under the SIL Open Font License.

## Credits

`src/data/srd-monsters.json` holds the monsters of the System Reference Document 5.2.1, converted from the npm package `@opencharacter/5e-srd-5.2` (CC-BY-4.0) into this site's format.

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.
