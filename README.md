# MultiElementAirfoil

[**Open the interactive airfoil tool**](https://shubham-aero.github.io/MultiElementAirfoil/) · [Offline HTML](https://github.com/shubham-aero/MultiElementAirfoil/raw/refs/heads/main/MultiElementAirfoil.html) · [Source ZIP](https://github.com/shubham-aero/MultiElementAirfoil/raw/refs/heads/main/MultiElementAirfoil_Source.zip)

MultiElementAirfoil runs single-section and multi-element airfoil studies in your browser. Start with a NACA section or a slat, main and flap assembly, or import your own coordinates. The independent solver runs locally. Save the HTML and open it directly for offline use.

## Viscous polars, transition and separation

1. Open **Viscous polars** and enter angles and up to five Reynolds numbers in millions.
2. Choose **Iterative** displacement feedback or **One-way**, then select **Simplified e^N** with an adjustable Ncrit or **Michel** transition.
3. Select **Compare both** to overlay free and prescribed transition. Set separate upper and lower trip positions for each element and run the sweep.
4. Inspect the drag polar and the transition, laminar separation and turbulent separation plots. Click a point and use **Open in Analysis** to see the full boundary-layer and pressure distributions.
5. Save inputs with **Project** and download the detailed results with **Export CSV**.

[Example project](src/examples/Viscous_high_lift.json) · [Example results](src/examples/Viscous_high_lift.csv) · [Methods and usage](src/README.md) · [Numerical checks](src/verification.txt)

## Other studies

- **Analysis** shows the flow field, pressure distribution, boundary layers, element loads and numerical checks. In **Element loads**, select Main alone and choose **Solve and pin** for a pressure comparison with the full assembly.
- **Polars** sweeps one variable, including incidence, lift target, Mach, Reynolds number, flap geometry and panel resolution.
- **Design** compares slot gaps and deflections, and supports bounded pressure matching.

## Model limits

The model combines linear vortex panels, integral boundary layers and optional source-sheet displacement feedback. Drag and separation are estimates. Laminar separation assumes immediate transition and reattachment. Unconverged points and early turbulent separation leave gaps in the performance curves. Treat the results as preliminary, particularly at high incidence. The solver cannot predict stall, maximum lift, separated wake mixing or transonic shocks.

## Build and verify

The editable modules are in [src](src/). Run `python3 release.py` at the repository root with Python 3 and Node.js 18 or later. This rebuilds the standalone app, runs the numerical checks, regenerates the examples and packages the source ZIP. GitHub Pages serves `docs/index.html` from `main`, identical to the offline file. The source ZIP also contains the built page in `dist/index.html`.
