# Lamp Engine

A small, plain engine for finding merchant cash advance (MCA) prospects and handing them to Lamp's reps. It reads lists of businesses, keeps each business once, checks whether it fits an MCA, scores it A, B or C, writes a call sheet, and puts the leads into getlamp.app (Engine leads).

It uses no AI and no paid services, and needs nothing installed beyond Python 3.9 or newer.

## How it works

1. **Collect.** Each source in config.json is a CSV file or a public open-data dataset. Rows become businesses with a name, phone, email, city, state, industry, start date and monthly revenue, whichever the source has. Every source adds a signal word to what it finds (for example ucc_filing).
2. **Keep each business once.** A business is matched by its cleaned name and state ("Acme Paving, LLC" and "ACME PAVING INC" in New York are one business). A second sighting fills in blanks and adds its signal; it never overwrites what is already kept.
3. **Check the fit.** A business is tier X (not called) when it is on the do-not-contact list, has no phone, is outside Lamp's states, is in an excluded industry, is newer than the minimum time in business, or makes less than the minimum monthly revenue. A value nobody knows never fails a check.
4. **Score.** Businesses that fit get points: the signal points in config.json, plus one each for being in business twice the minimum, a known monthly revenue, and an email. The points decide A, B or C. Each lead carries one sentence saying why.
5. **Call sheet.** Today's A and B leads, best first, as a CSV.
6. **Hand out.** The engine asks getlamp.app which reps can take leads and how many untouched leads each already has, then shares out the best leads first, up to leads_per_rep each. Without --live, Lamp only checks them and saves nothing.

## Setting it up

1. Copy config.example.json to config.json and set the numbers with your funders: states, minimum months in business, minimum monthly revenue, excluded industries, signal points and tier cut-offs.
2. Point each source at a real file or dataset and map its columns. Put downloaded files in data/inbox/.
3. Set the push secret in the environment as LAMP_ENGINE_PUSH_SECRET. It must equal ENGINE_PUSH_SECRET in getlamp.app's settings. Keep it in Lamp's password manager, never in a file in this folder.
4. Try it: python3 run.py daily (a dry run), then python3 run.py daily --live.

config.json and data/ are kept out of git on purpose: they hold Lamp's settings and lead data.

## Commands

- python3 run.py collect: read every source
- python3 run.py score: tier every lead not yet handed out
- python3 run.py sheet [file.csv]: write the call sheet
- python3 run.py push [--live]: hand leads to reps (dry run without --live)
- python3 run.py suppress VALUE WHY: add a phone, email or business name to do-not-contact
- python3 run.py status: what is in the store
- python3 run.py daily [--live]: all of the above in order

To run it every weekday morning, schedule python3 run.py daily --live with cron (Linux), launchd (Mac) or Task Scheduler (Windows), with LAMP_ENGINE_PUSH_SECRET set for that job.

## Stopping it

- **A run that is going now:** press Ctrl+C in the window it is running in. Leads it already handed to Lamp stay marked as handed out. If it stops in the middle of a hand-off, the next run sends that batch again and Lamp updates those leads instead of adding them twice.
- **The weekday schedule:** take the job out of the scheduler. Nothing runs until you put it back.
  - Mac (launchd): run launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/NAME.plist (NAME is the job's file), then move that file out of LaunchAgents so it does not start again at the next login.
  - Linux (cron): run crontab -e and delete the run.py daily --live line, or put # in front of it.
  - Windows: in Task Scheduler, right-click the task and choose Disable.
- **Keep it collecting but hand nothing to reps:** change the scheduled job to python3 run.py daily, without --live. It still collects, scores and writes the call sheet, and sends nothing to Lamp.
- **Stop one source:** take it out of config.json.
- **Check that it stopped:** python3 run.py status shows how many leads have been handed out. After the next scheduled time that number should not have gone up, and no new engine leads should appear in the portal.

## Where MCA leads usually come from

- **UCC filings.** A business with a recent UCC-1 has used financing against its assets or receivables, often a merchant cash advance. Each state's Secretary of State keeps them; many offer bulk exports or paid data feeds.
- **New business registrations.** State business registries list newly formed companies. They are new, so most fail the time-in-business check until they age; keep them and re-score.
- **Permits and licenses.** Building permits, contractor licenses and trade licenses show businesses that are active and growing. Many cities and states publish them as open data.
- **Bought or shared lists.** Data vendors sell business lists with phones and revenue bands. Check how the vendor got consent before calling or texting from them.

## Rules of the road for MCA outreach

- An MCA is the purchase of a share of future receivables, not a loan. Never call it a loan in scripts, emails or ads.
- Calls and texts are covered by the TCPA. Scrub against the National Do Not Call Registry and Lamp's own do-not-contact list, and get consent before using an autodialer or texting a mobile number.
- When someone asks not to be contacted, add them right away with python3 run.py suppress. The engine never sends a suppressed business again.
- Several states (for example New York, California, Utah and Virginia) require written disclosures on commercial financing offers, MCAs included. That happens at the offer, in Lamp's own process, not in this engine.
- Use public and licensed data only, as each source's terms allow.

## What is in the folder

- run.py: the commands
- engine/normalize.py: cleaning names, phones, states and emails
- engine/store.py: the lead store (data/leads.sqlite) and the do-not-contact list
- engine/sources/: CSV files and open-data datasets
- engine/score.py: the fit checks and the A, B, C score
- engine/sheet.py: the call sheet
- engine/portal.py: handing leads to getlamp.app
- tests/: run with python3 -m unittest discover tests

## Ideas for later

Ways to grow it, each as its own step: more sources (one file per source in engine/sources/) and checking phones against the Do Not Call Registry automatically.
