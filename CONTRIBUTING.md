<!-- Copyright (C) 2026 Quopt IT Services B.V. SPDX-License-Identifier: AGPL-3.0-only OR LicenseRef-Quopt-Commercial. Dual licensed: AGPL-3.0 or a commercial licence, see LICENSING.md. -->
# Contributing

Thank you for wanting to improve this kit. Tell us in an issue where an agent went wrong: the question, what it made, and what it should have made. Do not include personal or confidential data.

## Contributor License Agreement

The kit is available under the AGPL-3.0 and under commercial terms (see [LICENSING.md](LICENSING.md)). To make that possible, every contributor accepts the [Contributor License Agreement](CLA.md). You keep the copyright in your work. A change is merged only after you post this exact comment on your pull request:

    I have read the CLA Document and I hereby sign the CLA

If you contribute for an employer or a client, name that organisation; you confirm that you may accept the CLA for it (section 1.6). You must be at least 18 years old, or have the consent of your parent or legal guardian.

## Third-party work

Nothing made by others is added before its licence is checked. Allowed for code: MIT, BSD, Apache-2.0, ISC, 0BSD and MPL-2.0. Allowed for data: CC BY, CC0, and plain facts and numbers. Not allowed: GPL, LGPL or AGPL of others, licences that forbid commercial use, and anything without a clear licence.

## Before you open a pull request

Run `node test.mjs`. It checks and runs the templates, and it needs internet.

## A new version of Quopt Studio

`studio.json` names the commit of [quopt-studio](https://github.com/Quopt/quopt-studio) that the kit uses. To move to a newer one: change `commit` and `version`, run `node qs.mjs setup` and `node test.mjs`, and run the example models. Use a released version (a tag) that is live on https://community.quopt.com, so that a model that runs here also runs there.
