# JevGuard project website

[Project page](https://safetytest123.github.io/JevGuard_website/) · [Paper](paper/jevguard.pdf) · [Aggregate results](paper/results.csv) · [BibTeX](paper/jevguard.bib)

This static site is served from the root of the main branch by GitHub Pages. It requires no build step or third-party services. The interactive decision trace replays a recorded example. It does not contact an inference endpoint.

The results and timing tables correspond to Table 1 and Figure 1. The CSV stores unrounded live utility and attack success percentages, their difference in points, and separate single-sequence replay measurements. The demonstration under `cases/` is one example from its original run, with internal addresses redacted.

When updating the preprint, synchronize the PDF, bibliography, aggregate results, overview figure and visible tables with the same revision. Keep checkpoint files, private logs and training examples outside this public site. Test both rule modes, all benchmark tabs, video captions and citation copying at desktop and phone widths. All asset paths must work under the project subdirectory.
