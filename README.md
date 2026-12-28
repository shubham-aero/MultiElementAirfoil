# MultiElementAirfoil

[**Open the interactive airfoil tool**](https://shubham-aero.github.io/MultiElementAirfoil/) · [Offline HTML](https://github.com/shubham-aero/MultiElementAirfoil/raw/refs/heads/main/MultiElementAirfoil.html) · [Source ZIP](https://github.com/shubham-aero/MultiElementAirfoil/raw/refs/heads/main/MultiElementAirfoil_Source.zip)

MultiElementAirfoil runs single-section and multi-element airfoil studies in your browser. Start with a NACA section or a slat, main and flap assembly, or import your own coordinates. The independent solver runs locally. Save the HTML and open it directly for offline use.

## Transonic flow and shock prediction

1. Open **Transonic**. Select **Current assembly** for a single or multi-element geometry, or **NACA 0012 test** for a benchmark at Mach 0.80 and 1.25°.
2. Choose a mesh and click **Run Euler**. Inspect Mach, Cp, total pressure ratio or density gradient. Toggle the mesh, sonic line and shock markers. Zoom, pan and probe the computed field.
3. Under **Shocks**, review local x/c, upstream and downstream Mach, pressure ratio and ΔCp on each element. Check **Convergence** and repeat with a finer mesh.
4. For the default slat, main and flap, try a **Mach sweep** from 0.60 to 0.68 in steps of 0.04 at 0°. Select individual cases to compare pressure drag and shock position.
5. Use **Export** for CSV tables, a VTK field for ParaView or a PNG. **Project** saves inputs for offline use.

[Single-section project](src/examples/Transonic_NACA0012.json) · [Three-element project](src/examples/Transonic_three.json) · [Example shock table](src/examples/Transonic_three_shocks.csv) · [Equations, limits and benchmark](src/README.md#transonic-flow-and-shock-prediction)

The independent finite-volume Euler solver accepts subsonic free streams from Mach 0.35 to 0.95 and resolves local supersonic flow. Its shock markers are estimates from surface pressure and Mach changes. Pressure drag includes numerical losses. This inviscid study excludes skin friction, shock-induced separation and buffet. Check residuals, mesh sensitivity and independent data before using these results for design.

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

The low-speed model combines linear vortex panels, integral boundary layers and optional source-sheet displacement feedback. Drag and separation are estimates. Laminar separation assumes immediate transition and reattachment. Unconverged points and early turbulent separation leave gaps in the performance curves. Treat the results as preliminary, particularly at high incidence. The low-speed solver cannot predict stall, maximum lift, separated wake mixing or transonic shocks.

## Build and verify

The editable modules are in [src](src/). Run `python3 release.py` at the repository root with Python 3 and Node.js 18 or later. This rebuilds the standalone app, runs the numerical checks, regenerates the examples and packages the source ZIP. GitHub Pages serves `docs/index.html` from `main`, identical to the offline file. The source ZIP also contains the built page in `dist/index.html`.
