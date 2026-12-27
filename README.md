# MultiElementAirfoil

[**Open the airfoil tool online**](https://shubham-aero.github.io/MultiElementAirfoil/)

SectionLab is an interactive low-speed airfoil workbench for single sections and assemblies with slats and flaps. It runs in your browser.

## Run offline

Download [SectionLab.html](./SectionLab.html) and open the saved file in a current desktop browser. No installation or server is needed.

## Try a high-lift comparison

1. Start with the three-element example and open **Element loads**.
2. Select **Main** alone and choose **Solve and pin**. The pressure chart now compares the isolated main element with the full assembly.
3. Open **Design** and select **Rigging study** to compare flap gaps and deflections. Check flagged operating points before interpreting the results.

## Source and verification

[SectionLab_Source.zip](./SectionLab_Source.zip) contains the source modules, build script, numerical tests, documentation and sample cases. Extract it and open the included README for the methods and verification results.

The model uses linear vortex panels and a one-way integral boundary layer. Use it for preliminary comparisons. It does not predict stall, maximum lift, separated wakes or transonic shocks. Drag and separation indicators are approximate.

## GitHub Pages

GitHub Pages serves `docs/index.html` from the `main` branch. It is the same HTML as the offline download. Keep the two files in sync when updating the tool.
