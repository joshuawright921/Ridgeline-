# Security and data handling

## What must never be in this repository

This is a public repository. Do not put any of the following in code, issues, pull requests, discussions, commit messages, screenshots or attached files:

- Real frequencies, net or channel assignments, crypto or hopset information
- Real emitter, unit or sensor locations, grids or names that identify a unit
- Threat parameters, enemy equipment sensitivities, J/S thresholds or other data from intelligence or EW references
- Saved plans (`*_plan.json`), KMZ files or slides made with real data
- NGA DTED or other limited-distribution data
- Access tokens, keys or passwords (for example `LATTICE_TOKEN`)
- Anything classified or Controlled Unclassified Information (CUI)

Use synthetic terrain (**Try demo terrain**, or `test/make_fixtures.py`) and notional values to reproduce a problem. If you are unsure whether something is releasable, leave it out and describe the behavior instead.

**If sensitive data is posted by mistake,** don't just delete it in a new commit, because it stays in the git history. Contact the maintainers privately straight away (see below) and report it through your security manager.

## Reporting a vulnerability

Report security issues privately through GitHub's **Report a vulnerability** button on the repository's **Security** tab, not as a public issue. Include the version or commit, the steps to reproduce and the impact.

You should get a response within 7 days.

## Design notes for reviewers

- **The app** is one HTML file with no external scripts, fonts or CDNs. It makes network requests only when the user chooses an online basemap (tile requests to that provider) or connects to a live relay.
- **The live relay** (`relay/ridgeline_relay.py`) uses only the Python standard library. It binds to `127.0.0.1` by default and refuses any other address unless an access key is set. The Lattice token is read only from the `LATTICE_TOKEN` environment variable, never from the command line. TLS uses the system store or a CA bundle passed with `--ca-file`.
- **A Google Maps API key**, if entered, is held in memory only. It is never saved to browser storage or plan files.
- **Exported slides** omit Google imagery, in line with Google's terms.
