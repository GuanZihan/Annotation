# CT Caption Review: GitHub Pages

This static site shows the original and boxed images, the reference answer, and
five candidate descriptions. Automatic scores and model metadata are NOT shipped.
No account, Python server, API key, or database is needed to annotate.

## Publish

1. Confirm that you may publicly share these images and descriptions.
2. Create a separate GitHub repository. Upload the CONTENTS of the exported site
   directory: `index.html`, `app.js`, `pages.js`, `style.css`, `study.json`,
   `assets/`, and `.nojekyll`. Do not upload the private experiment ZIP, scored
   study, CSV scores, API configuration, or annotation database.
3. In Settings > Pages, choose Deploy from a branch, `main`, `/ (root)`, and Save.
4. Share `https://YOUR-USER.github.io/YOUR-REPOSITORY/` after deployment succeeds.

Images, reference answers, and candidate texts in the published site are public.
An annotator ID is only a pseudonym, not a login or access-control mechanism.
Candidate and sample presentation orders are reproducibly shuffled per ID.
The static shuffle is independent of the Python server's shuffle.

## Annotate and return results

Enter an anonymous ID. Rank best to worst, using ties when appropriate, and click
Save ranking & next. Only saved rankings are retained in this browser.
Export my rankings downloads `rankings_STUDY-ID_ANNOTATOR-ID.json`.
Send this file to the study organizer by your agreed channel. There is no automatic
submission to GitHub or the organizer. Keep a backup even before finishing.

To resume on another computer, open the SAME study, enter the SAME ID, and use
Import rankings. Wrong-study, wrong-ID, invalid, and duplicate entries are rejected;
conflicting saved rankings require confirmation before replacement. Browser history
clearing, private mode, or changing browser profiles can lose local progress.
Shared computers should use separate browser profiles. Avoid simultaneous tabs
editing the same sample. Export files contain notes: do not enter personal data.

## Organizer commands (in the private project checkout)

Create a new export; existing directories are never overwritten:

```bash
python3 -m synthesize.annotation.export_pages \
  --study-dir outputs/annotation/caption_ranking_iter002_2b_highscore10_each \
  --output-dir outputs/annotation/pages_iter002_highscore
```

Preview over HTTP, not by double-clicking HTML:

```bash
python3 -m http.server 8765 --directory outputs/annotation/pages_iter002_highscore
```

Keep the original `scored_study.json` PRIVATE for analysis. Collect returned JSONs
in a local `returned_rankings/` directory. Analysis needs `scipy`:

```bash
python3 -m pip install scipy
python3 -m synthesize.annotation.import_results \
  --study-dir outputs/annotation/caption_ranking_iter002_2b_highscore10_each \
  --input returned_rankings/*.json \
  --output-dir outputs/annotation/human_results_iter002_v1
```

This creates a separate SQLite database, an import audit, and `analysis/` containing
`candidate_metrics_and_human_ranks.csv`, `within_sample_correlations.csv`, and
`summary.json`. It does not write to the source study/database. Supply a new output
directory each time. Identical duplicate submissions across files are counted once;
conflicting versions are rejected, not silently resolved. Supply only the intended
final version for each annotator, or non-conflicting partial exports.

The high-score subset was selected using automatic metrics. Its correlations with
human rankings are exploratory and do not represent random validation sampling.
