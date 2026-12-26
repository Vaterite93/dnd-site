# dnd-site

A website for running a D&D campaign: session notes, world maps with markers, character sheets with click-to-roll dice, and battle maps.

**This repository is public.** Only made-up sample content belongs here. Real campaign notes, maps and secrets must never be committed.

## What works

- **Notes:** session notes and lore pages in Markdown, `[[Page title]]` links, search, and DM-only pages and sections.
- **World maps:** upload a picture, place and drag markers, write notes on them, link them to pages or other maps, and choose who sees each one.
- **Characters:** fifth edition sheets with rolls for checks, saves, attacks and damage, plus hit points, death saves, spell slots and inventory.
- **D&D Beyond import:** reads the PDF that D&D Beyond exports. The file is read in the browser.
- **Battle maps:** grid, tokens, turn order, conditions, distance measuring and fog. A size such as `30x20` in the file name sets the grid.
- **Dice:** a shared roll log, advantage and disadvantage, criticals, and hidden DM rolls.

## Current limits

Data is saved in one browser only. "Viewing as" switches between preview profiles and is not a login: anyone using that browser can read everything. Firebase will add real logins and shared data.

## Run it

```sh
npm install
npm run dev      # local site
npm test         # tests
npm run build    # type check and build into dist/
```

## How it is put together

- `src/lib/store.ts` holds all data. Storage sits behind its `Backend` interface.
- `src/lib/access.ts` decides who can see and edit what. Database rules must enforce the same thing.
- DM-only details are separate `secrets` documents, so a database can withhold them entirely.
- `src/lib/seed.ts` is the sample campaign.

## Credits

This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

This is an unofficial fan project and is not affiliated with Wizards of the Coast or D&D Beyond. Fonts are Grenze Gotisch and Alegreya Sans, under the SIL Open Font License.
