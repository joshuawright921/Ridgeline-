# Contributing to Ridgeline

Thanks for helping. Bug reports, fixes and new planning features are all welcome.

## The one rule

**No real operational data, anywhere.** That covers frequencies, locations, unit names, threat parameters and DTED. Read [SECURITY.md](SECURITY.md) before opening an issue or pull request. Use the synthetic demo terrain and notional emitters.

## Getting set up

```
git clone https://github.com/joshuawright921/Ridgeline-.git
cd Ridgeline-
python build.py               # dist/Ridgeline.html
python test/make_fixtures.py  # synthetic DTED for the tests
node test/run_tests.js
```

Open `dist/Ridgeline.html` in Edge or Chrome to try your change. Edit the files in `src/`, not the built file.

## Project principles

- **One offline file.** The built app must run from `file://` with no network. Don't add CDNs, web fonts, external scripts or a framework. Add a dependency only if it can be inlined and its license allows that.
- **Readable source.** Reviewers in S6 and cyber offices need to read the code. Plain JavaScript, no minification and no obfuscation.
- **Engine and interface stay separate.** Math, parsing and file writers go in `src/engine.js`, which has no DOM access and runs in Web Workers and in Node. Everything on screen goes in `src/app.js` and `src/view3d.js`.
- **Briefing quality.** Visual changes should look right on a 1920×1080 slide. Check the slide export as well as the screen.
- **Honest models.** If a feature makes a modeling assumption, say so in the interface or the [user guide](docs/USER_GUIDE.md#model-and-limits).

## Tests

Add or update a test in `test/run_tests.js` for any change to `src/engine.js`. Tests use only Node's standard library. CI runs the tests and the build on every pull request.

## Pull requests

1. Make a branch from `main`.
2. Keep each pull request to one change, and describe what you changed and how you checked it. Include a screenshot for visual changes.
3. Update `docs/USER_GUIDE.md` and `CHANGELOG.md` if behavior changes.
4. Sign off every commit (`git commit -s`) to certify the [Developer Certificate of Origin](https://developercertificate.org/). Contributions are released under the project's [license](LICENSE.md).

## Reporting bugs

Use the issue templates. Give the browser and version, what you did, what you expected and what happened, using synthetic data.
