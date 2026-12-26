# Licensing

Copyright (C) 2026 Quopt IT Services B.V. (KvK 58401032), the Netherlands.

This repository contains the **Quopt Studio agent kit**: instructions, commands and templates with which an AI agent makes model files (`.qs`) for Quopt Studio.

The kit is **dual licensed**, except for its templates (see below). You may choose one of these two options.

## Option 1: GNU Affero General Public License, version 3

You may use, study, change and share this repository under the terms of the GNU Affero General Public License, version 3 (AGPL-3.0). The full text is in the [LICENSE](LICENSE) file.

In short, and without replacing the licence text:
- you may use the kit for any purpose, also commercially;
- if you distribute the kit, or a modified version of it, you must make the complete source code available under the AGPL-3.0;
- if you let users interact with a modified version of the kit **over a network** (for example as a web service or SaaS), you must offer those users the complete source code of your modified version under the AGPL-3.0;
- the kit comes without any warranty.

SPDX identifier: `AGPL-3.0-only`

## Option 2: Commercial licence

If the AGPL-3.0 does not fit your situation, a commercial licence from Quopt IT Services B.V. is available. Examples:
- you want to combine the kit with proprietary software without publishing your source code;
- you offer the kit as a service and do not want to share your modifications;
- your organisation does not allow AGPL software;
- you need warranties, support or indemnification.

Contact: **sales@quopt.com**

SPDX identifier: `LicenseRef-Quopt-Commercial`

## Which files are covered

All files in this repository are covered by this dual licence, except the folder `templates/`.

**The templates are free to copy.** The files in `templates/` are under the BSD Zero Clause License ([templates/0BSD.txt](templates/0BSD.txt)): use, change and share them for any purpose, without naming the source.

**What you make is yours.** A model file (`.qs`), a report or another result that you, or an AI agent working for you, make with this kit is not covered by the licence of this kit or of Quopt Studio. That is also true when it follows the format, the step types or the examples of code in the instructions, or holds parts of a template. Quopt claims no rights in it.

**Data keeps its own licence.** Figures of statistical offices and other sources that a model reads or stores stay under the licence of their maker, named in the data entry of the model. The figures that `templates/living-alone.qs` reads are of Statistics Netherlands (CBS), CC BY 4.0.

**The example models** in https://github.com/Quopt/quopt-studio-examples are not part of this kit and have their own licence.

**Third-party components** are not in this repository. `node qs.mjs setup` downloads them from their makers, under their own licences: NumPy, pandas, SciPy, scikit-learn and statsmodels (BSD-3-Clause) and DuckDB (MIT), and Quopt Studio itself (AGPL-3.0 or commercial).

## Contributions

Contributions are welcome. To keep dual licensing possible, every contributor signs the [Contributor License Agreement](CLA.md). See [CONTRIBUTING.md](CONTRIBUTING.md).

## Trademarks

This licence does not grant any rights to the names "Quopt" or "Quopt Studio", or to related logos, except as needed to describe the origin of the software.
