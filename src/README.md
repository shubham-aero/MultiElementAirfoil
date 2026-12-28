# MultiElementAirfoil

MultiElementAirfoil is a self-contained, two-dimensional airfoil workbench for comparing single sections, slats and slotted flaps. It includes a low-speed panel solver with integral boundary layers and a separate compressible Euler solver for transonic flow. There is no MIT code, binary, licence dependency, server or package installation.

## Run it

Open `dist/index.html` from the unzipped source directly in a current desktop browser with JavaScript enabled. The separate standalone HTML download contains the same application. The app uses local Web Workers for solves. A document preview or a locked-down browser that blocks JavaScript or blob workers may prevent execution.

All cases run locally. The only external links are optional references in Help. Save an input case with **Project > Save project JSON** before closing the tab. The app does not autosave. Pinned comparisons and study results live in memory. Export tables separately.

## Inverse design and geometry optimisation

Open **Design** for the two search modes. **Rigging study** is still available as a separate grid of gap and deflection values for multi-element assemblies. Design variables can affect any element, including an imported DAT profile. Each evaluation solves the full assembly. Trial 0 always denotes the starting geometry.

### Fit a pressure distribution

1. Choose **Inverse design**. A new study starts with a small illustrative suction change on the longest element. **Read current Cp** replaces the active target with pressures from the selected operating point. **Example target** subtracts a smooth pressure increment, with a peak change of −0.08 at x/c = 0.40. Both actions replace values on the current set of stations.
2. Pick the element, surface and operating point. Drag an orange station vertically, paste values in the table or import a [target CSV](examples/Inverse_target.csv). Each row contains local x/c, target Cp and an optional positive weight. Use 2 to 80 distinct stations per curve from 0.02 to 0.98. An optional header may start with x or x_local. Pressure plots place negative Cp at the top.
3. Use **Add curve** for another surface, element or operating point. Up to 12 unique combinations can be fitted together. The active curve selector switches between them. Changes to operating conditions keep existing targets. Reread baseline Cp if required. A second curve with unmodified baseline pressures can help preserve a surface during the fit.
4. Check **Design variables**. The initial five upper-surface bumps are editable. Specify the peak x/c and allowable change for each. A thickness variable moves upper and lower surfaces in opposite directions. Camber translates both in the same direction. Change or remove redundant variables when editing several curves.
5. Select **Fit geometry**. Compare the starting and fitted curves with the requested Cp. The headline error is the square root of the weighted mean of squared station errors across all curves. Each station weight is multiplied by its operating-point weight. A denser target curve has more influence at equal station weights.

Try the [two-point inverse project](examples/Inverse_two_points.json). A known small shape change on a NACA 2412 generates the pressure data on both surfaces at 3° and 1°. It is a numerical recovery exercise. The reference data come from the same solver. Inspect the [station errors](examples/Inverse_two_points_pressures.csv) and [resolution comparison](examples/Inverse_two_points_check.csv).

### Search for a better assembly

1. Choose **Geometry optimisation**. Select maximum lift, maximum estimated L/D, minimum drag, minimum absolute moment, reduced suction peak or a lift target. Reducing peak suction maximises the minimum Cp. Lift matching minimises the weighted mean absolute difference from the requested CL.
2. Set up to four operating points. Panel studies support fixed α or fixed CL with independent Reynolds and Mach numbers. Fixed lift solves for the angle of each trial. For a fair drag comparison, specify the required CL at each point and minimise drag. Fully fixed-lift studies exclude lift objectives. The panel L/D and drag objectives require boundary layers.
3. Set bounds and constraints. On the default three-element assembly, the initial search changes main-element camber, flap deflection, gap and overlap. Add slat or other shape and rigging variables as needed. Use a fixed objective and weighted operating points to explore an operating envelope. The objective averages each point's value with the specified weights. For L/D this averages individual ratios.
4. Select **Optimise geometry**. Search history tracks the best feasible score and the individual trials. **Lift vs drag** marks points that no other feasible sample beats or equals in both lift and drag while strictly improving at least one. This is a sampled frontier. A search focused on a single objective may cover only part of the trade-off.
5. Select a chart point, the trial dropdown or a row number in **Trial log**. Compare the original dashed outline with the candidate, inspect the design-variable changes and review loads at each flow point. **Check resolution** repeats the original and selected solves with more panels or the next finer Euler mesh, keeping physical placement fixed. The comparison is diagnostic and leaves the original ranking intact.
6. Use **Apply in Analysis** or **Apply in Transonic** only after reviewing the result. In a multi-point study, choose which point to open. Fixed-CL points reopen at the solved angle. The application pins a matching initial panel solution when available. Use **Restore baseline** before the next assembly edit to recover the study. Applying a transonic design loads the selected flow and mesh settings for a fresh **Run Euler**.
7. **Export** saves all trial inputs, objectives, loads and exclusion messages in CSV. The selected geometry can be saved as JSON, a local DAT section or a blade assembly without applying it. For an inverse study, the active target and station-by-station comparison are also available. **Project > Save project JSON** saves the active design inputs. Reopen the project and run the calculation to regenerate the trial history.

The [slat, main and flap project](examples/Optimise_slat_main_flap.json) includes [all trials](examples/Optimise_slat_main_flap_trials.csv), a [candidate project](examples/Optimise_slat_main_flap_candidate.json) and a [resolution comparison](examples/Optimise_slat_main_flap_check.csv).

### Variables, constraints and solver limits

| Control | Interpretation |
| --- | --- |
| Min Δ and Max Δ | Changes from the starting design. Include zero. A one-sided interval may put zero at one bound. |
| Upper, lower and camber | Positive amplitudes move the selected surface or both surfaces upwards. Bounds are in percent of each local chord. |
| Thickness | Total local thickness change in percent of local chord. Upper and lower amplitudes each receive half the change with opposite signs. |
| Deflection | Degrees about the leading edge, positive trailing-edge down. |
| Chord, LE x and LE y | Additive changes in percent of the common reference chord. Chord changes preserve the leading edge before slot positioning. |
| Gap and overlap | Changes in percent of the common reference chord. The unspecified member of a pair stays at its starting value. The moving section follows its reference element. A chain of references is allowed, a loop is rejected. Choose either slot variables or LE offsets on a given moving element. |
| Retained thickness and area | Percent of each initial normalised section. Thickness uses interpolation on upper and lower surfaces at 99 stations, x/c = 0.01 to 0.99. Area is measured on the unit-chord profile. These are geometric checks, with no structural model. |
| Minimum clearance | Minimum over all pairs of panelled contours in percent of reference chord. Touching, intersecting and collapsed contours are invalid. |
| Aerodynamic constraints | Optional minimum CL, upper bounds on CD and absolute Cm, and a lower bound on minimum Cp. Every point must satisfy every enabled constraint. |

Choose 1 to 18 variables and a budget of 4 to 250 distinct trials, including the initial design. A profile may have up to 24 shape modes, counting existing modes. Each thickness variable uses two. More variables require more trials. The worker can be cancelled from the progress banner. Increasing the budget, mesh density and number of points increases the cost.

Panel settings come from the sidebar. At each trial the solver reuses the panel system across operating points. Strong flow warnings, missing required loads, the sonic limit and unconverged displacement iterations exclude a trial. Lesser cautions remain visible. A late separation flag or a change in transition prediction may materially affect rankings. Large lift at high incidence is not evidence of improved stall behaviour.

**Transonic Euler** is available in both design modes at fixed incidence. Every trial uses the compressible flow solver on the modified geometry. Start with Quick and a small budget, then check resolution. The Euler CD objective is inviscid pressure drag, including numerical losses. Euler L/D optimisation is disabled. The operating-point table reports the strongest detected surface shock when available. Movement across a discrete shock can make pressure targets difficult to fit. Use sufficiently resolved and physically consistent targets. Non-converged trials are excluded.

### Numerical method and reproducibility

The geometry builder applies bounded Hicks-Henne functions on the unit-chord profile, then scales, rotates and positions the elements. The shape basis at peak position p is sin³(π x^(log(0.5)/log(p))). It preserves both endpoints. The original geometry is rebuilt for every trial to avoid accumulating offsets.

Inverse design uses a finite-difference Jacobian of the weighted pressure residuals with respect to variables scaled by their allowed ranges. A damped Gauss-Newton step is projected onto the bounds and backtracked. One-sided probes are also eligible trials. The direct search polls positive and negative coordinate steps, tries combined improvements and extrapolates promising directions. On unsuccessful polls it tests diagonal movements and reduces step size. Trial evaluations are cached within each run. Geometry and flow feasibility take priority over objective value. Infeasible iterates can guide the search toward feasibility but cannot be applied or ranked as winners. Both searches are local. They offer no guarantee of uniqueness, global optimality or experimental accuracy.

From Node.js in the source directory, run a study directly.

```js
const F = require('./solver.js')
const D = require('./design.js')
const config = F.preset('three')
const options = D.defaults(config, 'optimise')
options.limits.gap = 1.0
options.limits.cm = 0.22
const study = D.run(config, options)
if (study.best >= 0) {
  const chosen = D.candidate(study, study.best)
  console.log(chosen.elements, study.rows[study.best].value)
  const refined = D.checkResolution(config, options, study.rows[study.best].b)
  console.table(refined.rows.map(({cl, cd, ld, feasible}) => ({cl, cd, ld, feasible})))
}
```

## Transonic flow and shock prediction

Select **Transonic** to solve the steady, two-dimensional compressible Euler equations on the current assembly. **NACA 0012 test** temporarily substitutes a unit symmetric section with a quarter-chord reference. **Current assembly** brings back the editor geometry. Set incidence, Mach and mesh density here. The low-speed Mach setting, panel count, Reynolds number and boundary-layer controls do not set Euler flow conditions. The moment centre for the current assembly comes from **Analysis > Solver settings**.

1. Start with the NACA 0012 test at M∞ = 0.80, α = 1.25°, Standard mesh and 2,600 steps. Click **Run Euler**. Inspect the white M = 1 contour, then switch from Mach to Cp, total pressure ratio or density gradient. Scroll to zoom, drag to pan, hover to probe, and toggle the mesh.
2. Read **Shocks** for upper and lower local x/c, sample spacing, pre- and post-compression Mach, static pressure ratio and ΔCp. The headline position is the largest ΔCp among the current candidates. Check the element and side when comparing operating points. Click a marker label to open the table. **Surface** overlays the upper and lower traces. Markers on traces use the downstream endpoint of the steepest edge.
3. Review **Convergence**, then rerun with a finer mesh. A small residual indicates that the discrete equations have settled. Shock strength, location and small pressure drag can still depend on mesh spacing and the outer boundary.
4. Try the three-element preset at M∞ = 0.64, α = 0° on Quick. In **Mach sweep**, enter 0.60 to 0.68 in steps of 0.04. Click a row or point to inspect its field. Each Mach point starts independently on the same mesh. Sweeps can descend, take 2 to 21 points, and stop at the last step inside the interval. Supported inputs are 0.35 ≤ M∞ ≤ 0.95 and −15° ≤ α ≤ 15°. Large deflections and narrow passages can produce unrealistic attached flow, poor mesh quality or failure to converge.
5. **Export** provides CSV files for the full sweep, shock candidates, element loads, surface nodes and residual histories. The selected field is available as an ASCII unstructured triangular VTK file for ParaView and as a PNG view. **Project** stores inputs, including the geometry choice. The field is recomputed on demand.

Ready-to-run studies are in [Transonic_NACA0012.json](examples/Transonic_NACA0012.json) and [Transonic_three.json](examples/Transonic_three.json). Their CSV files contain computed values. These cases test numerical behaviour. No experimental multi-element transonic validation has been performed.

### Euler formulation and interpretation

The implementation in `euler.js` uses an ideal gas with γ = 1.4, density scaled by ρ∞, velocity by a∞, and pressure by ρ∞ a∞². The far field fixes the free-stream state at a radius of 14 assembly spans in the section plane, using the larger of the horizontal and vertical extents. Solid surfaces carry slip-wall pressure fluxes. The wall sampling tightens at the nose, trailing edge and narrow gaps. The mesher inserts points into a Delaunay triangulation, removes solid interiors, smooths interior points and checks that every prescribed boundary edge survives. The four mesh levels target 44, 76, 120 and 176 intervals per side on the longest element before local refinement.

The conservative state advances by vertex-centred finite volumes on median duals. Roe fluxes use an acoustic entropy fix. A first-order startup blends into weighted least-squares reconstruction with pressure-jump limiting. Lower-upper symmetric Gauss-Seidel sweeps accelerate local pseudo-time stepping. Local updates are reduced when density or pressure leaves the numerical safeguards. The scaled RMS combines the mass and momentum residuals with 0.4 times the energy residual, each scaled by the local sum of spectral radii. The stopping criterion is RMS below 10⁻⁶ at or after step 160, checked every 20 steps and at the requested limit. If the limit is reached without convergence, inspect the diagnostic iterate and history. The summary and load exports withhold performance and shock estimates. Failed sweep points retain an explanation.

Cp = (p − p∞) / (½ ρ∞ V∞²). The pressure force is integrated over each wall and resolved perpendicular and parallel to the free stream. All elements share the assembly reference chord. Cm is nose-up positive. CD,p includes wave effects and numerical dissipation. It is neither a pure wave-drag coefficient nor total viscous drag. The total pressure plot shows local Pt/Pt∞ from the ideal-gas stagnation relation. The density-gradient display uses log₁₀(1 + |∇ρ|) on each triangle in reference coordinates. Colour scales saturate at the displayed limits.

Surface scanning proceeds from the leading edge toward the trailing edge on both branches. A detector looks near each downward sonic crossing for a concentrated pressure rise. It requires at least two supersonic samples, forward flow at the jump samples, M₁ ≥ 1.04, M₂ < 1, a Mach drop above 0.065, p₂/p₁ > 1.075 and a single-edge rise above 1.7%. The peak pressure gradient must exceed 1.19 times the neighbourhood mean. The reported local x/c is the steepest edge midpoint. Neighbouring monotone samples supply the jump estimates. Weak flags indicate M₁ < 1.13 or an edge pressure rise below 5%. These thresholds are implementation choices. Smooth recompression can give a weak candidate. A pocket ending at the last node does not establish a shock. Off-body waves are visible in the fields but the table reports wall intersections only.

The Euler and boundary-layer models run independently. There is no shock-induced separation, viscous shock interaction, transition response, stall or buffet model in this mode. The method is intended for exploratory comparisons. It does not reproduce full MSES capability.

### NACA 0012 numerical comparison

| Mesh at M∞ 0.80, α 1.25° | Nodes | CL | CD,p | Upper shock x/c |
| --- | ---: | ---: | ---: | ---: |
| Quick | 1,541 | 0.3402 | 0.02299 | 0.617 |
| Standard | 2,091 | 0.3407 | 0.02213 | 0.625 |
| Fine | 2,817 | 0.3368 | 0.02156 | 0.626 |

For orientation, [Nogueira et al., Table 2](https://juanesgroup.mit.edu/lcueto/pubs?action=AttachFile&do=get&target=nogueira_etal_cmame2_2010.pdf#page=10) give reference coefficients CL = 0.347 and CD = 0.02221. [Aerospace 10(3), 267, section 4.2](https://www.mdpi.com/2226-4310/10/3/267) describes an upper shock near x/c = 0.64 and a weaker lower shock. This implementation uses a closed trailing edge, finite outer boundary, and its own grids and pressure-jump detector. These comparisons check order of magnitude and location for one inviscid case. Refinement alone does not guarantee monotonically improving agreement.

For scripted studies, run the following from the source directory.

```js
const F = require('./solver.js')
const E = require('./euler.js')
const study = E.run(F.preset('three'), {
  mach: 0.60, end: 0.68, increment: 0.04, sweep: true,
  alpha: 0, steps: 2600, level: 0
})
console.table(E.table(study, 'summary'))
console.table(E.table(study, 'shocks'))
require('node:fs').writeFileSync('field.vtk', E.vtk(study.geom, study.cases[1]))
```

## First high-lift study

1. Select **Three elements**. The sample uses a NACA 4412 slat, NACA 2412 main element and NACA 2412 flap. It is an illustrative geometry with a common reference chord of one.
2. Select **Element loads**. Leave Main checked and choose **Solve and pin**. Return to **Pressure distribution**. The grey curves show the isolated main element under the same conditions. The coloured curves show all elements in the interacting assembly.
3. Select **Flap** in the sidebar. Use the rotation slider or type a deflection. Choose **Set gap & overlap**, select Main as the reference, enter a 2% minimum gap and 2.2% overlap, then apply. The ruler in the field shows the achieved gap. If space is tight, turn off Auto-run, edit several values and solve once.
4. Under **Polars**, sweep angle of attack from −4° to 12° in 1° steps. Switch the quantity to lift, moment, estimated drag, L/D or the drag polar. Click a point or row to read warnings and open its case. Pin a polar before changing the geometry to compare repeated sweeps of the same variable.
5. Under **Design > Rigging study**, choose the moving element and reference. Set the angle and gap ranges, fixed overlap, grid size and objective. Inspect a cell before applying it. The grid searches sampled cases only. Grey cells are excluded from ranking. Asterisks identify warnings. The map cannot predict maximum achievable lift.
6. Use **Checks > Run panel refinement study** to compare surface discretisations. A small numerical residual indicates that the panel equations were solved. It says little about the physical accuracy of a separated flow.

To isolate a single airfoil, use **Single element** or **Single · NACA 0012**. The single-element presets span a full unit chord. For a comparison at fixed reference area, use the subset feature in **Element loads** instead of switching presets.

## Viscous polars, transition and separation

Open **Viscous polars** for a sweep on the current geometry, Mach number, panel count and moment reference. Its Reynolds numbers, α range, transition and displacement settings are independent of the single-point controls. With auto-run on, the first visit can run a small default study. After editing, select **Run viscous polars**.

1. For a reproducible example, load `examples/Viscous_high_lift.json` through **Project > Open project**. Select **Run viscous polars**. The example compares the slat, main and flap at Re = 1, 2 and 4 million over −2° to 10° in 1° steps, with free transition and trips at 5% on both surfaces of all three elements.
2. Enter up to five reference Reynolds numbers in millions. An increment is a positive magnitude. A decreasing angle range runs backwards. The final endpoint is included when the step lands on it. Each sweep permits 2 to 450 points in total, with at least two angles per curve.
3. Choose **Simplified e^N** with Ncrit between 1 and 18, or the **Michel** correlation. Ncrit is the threshold for the accumulated logarithmic disturbance amplification. Smaller values tend to trigger transition earlier. In **Compare both**, free curves are solid and prescribed-trip curves are dashed. A trip at 1 leaves a surface free. The first satisfied criterion at a panel centre wins, with a trip first in a tie.
4. Use **Performance** to plot the drag polar, lift, drag, moment, L/D, friction integral or minimum Cp. Choose a curve under **Operating point**. **Surface events** shows both branches for the chosen element and curve. Change the event to distinguish transition, a laminar separation trigger and a turbulent separation indicator. Locations are sampled on the original panels. A missing event is left blank.
5. Select a chart point, table row or angle. Chordwise bars show approximate regimes on every element. A branch originates at the stagnation point and is named for the trailing-edge side it reaches. Near a displaced stagnation point, the simplified bar need not coincide with the geometric side. Choose **Open in Analysis** for the corresponding pressure, boundary-layer distributions and checks. The original sweep remains available when you return.
6. **Export CSV** includes every requested point and both branches of each element. Each row includes the operating conditions, assembly coefficients, local Re, trip and event locations, trigger, final N, branch drag, pressure-system residual, interaction diagnostics and messages. Filter by element and branch before aggregating repeated assembly coefficients. Blank drag or L/D means the model withheld the estimate. Incomplete points can retain diagnostic event locations from the final iterate.
7. **Project > Save project JSON** on this tab saves the sweep inputs with the geometry. Reopening restores the settings for a fresh run. Earlier version-1 geometry and project inputs can still be opened. CSV results are separate.

Single-point analysis retains the economical one-way Michel calculation by default. In **Solver settings**, enable boundary layers and select **Iterative displacement** or change the transition criterion to use those models for the other studies as well.

## Controls and conventions

| Item | Interpretation |
| --- | --- |
| Geometry | One to six nonintersecting contours, with 40 to 260 even panels per contour and 960 panels total. Click an element to edit its name, NACA code, chord, leading edge, angle, trips and shape. |
| Coordinates | x points right and y points up. Positions, gaps, overlaps and integrated loads use the common reference chord. Scale input coordinates before importing a multi-element file. |
| Angle | Positive incidence gives the oncoming velocity a positive y component in body coordinates. A positive element deflection rotates its trailing edge down about its leading edge. |
| Gap | Smallest Euclidean distance between the two panelled contours, as a percentage of reference chord. The automatic setter places a downstream element below an upstream trailing edge or an upstream element above a downstream nose. Use manual coordinates for other arrangements. |
| Overlap | Upstream trailing-edge x minus downstream leading-edge x. A positive value means longitudinal overlap. A gap sweep holds overlap fixed and vice versa. Deflection sweeps alone hold the leading-edge position fixed. |
| Re and Mach | Re uses the reference chord and is entered in millions. The low-speed Mach input has a 0 to 0.6 numerical range. Use low-speed, subcritical conditions and inspect warnings. Zero Mach switches off the pressure correction. |
| Force reference | Sectional CL and estimated CD use dynamic pressure times the common chord. Cm uses dynamic pressure times chord squared, with nose-up positive. Default moment point is (0.25, 0). The per-element LE moment column uses that element’s leading edge and the same reference chord. |
| Target CL | Solves for incidence on the attached-flow branch within ±25°. A converged numerical target can be physically unattainable. Geometry studies use the resulting fixed incidence unless the swept variable is target CL. |
| Transition | Trip x/c is local to the element. Setting it to 1 leaves transition free. An earlier natural trigger takes precedence. The boundary-layer chart uses assembly x/c, while the event table reports local positions. |
| Flow view | Drag a foil to translate it. Drag the background or hold Shift to pan. Zoom with the wheel. Select pressure, velocity or geometry. The ruler measures adjacent elements. Tracers illustrate steady streamlines and their display speed is arbitrary. |
| Pressure plot | More negative Cp appears higher. Solid lines represent upper surfaces and dashed lines represent lower surfaces. Hover to probe. The field colour scale saturates at its endpoints. |
| Shape design | Add Hicks-Henne modes in an element editor or use **Design > Inverse design**. Supply local x/c, target Cp and optional weights for one or more surfaces and operating points. Inspect the RMS error, shape and flags before applying. |

## Inputs and outputs

- Import pastes or reads two-column Selig loops, common Lednicer upper/lower blocks with point counts, or blade files with a four-value domain line and `999 999` delimiters. Put the points in trailing edge, leading edge, trailing edge order. Remove any extra numeric columns. An isolated DAT is normalised to unit chord. **Load DAT** in an element editor preserves placement and replaces the local shape.
- Import infers the chord from the trailing-edge midpoint and farthest surface point. It repanels each side by arc length. Very cambered contours may get a slightly different chord reference. A finite trailing-edge gap is tapered closed over the last 20% of local chord. Blunt trailing-edge base drag is outside the model. Keep the original coordinates.
- Export the local profile as DAT or the whole assembly as a blade geometry file. Blade export uses the current element order. For other solvers, check their expected top-to-bottom order, far-field bounds and trailing-edge rules. Blade import reads geometry only.
- Surface CSV includes panel positions, signed tangential speed, Cp, branch, boundary-layer data and status. Cf uses the edge dynamic pressure. Lengths such as θ and δ* are ratios to the common chord. Element CSV contains integrated loads and diagnostics. The pressure-drag projection is not a profile-drag estimate.
- Flow CSV contains the displayed field grid, with solid-body samples blanked. The PNG export contains the current field view. Polars and rigging studies export separate CSV files with warnings. Blanks in a drag column mean no estimate.
- **Project** saves input geometry and analysis settings as JSON. Use **Open project** to restore them. This is preferable to a geometry round trip when reproducing a result.

## What is solved

All elements contribute to one dense influence matrix. Each straight panel has linear vortex-sheet strength and separate endpoint unknowns at its trailing edge. Analytic logarithmic streamfunction integrals give the flux between every consecutive pair of surface nodes. Differences enforce zero panel-averaged normal flux for the initial potential flow. Each closed contour has one redundant flux equation. A difference condition between the tip and first interior strengths removes the unresolved opposite-sheet mode at a very thin cusp. Each body has its own Kutta condition.

Partial-pivoted LU solves the horizontal and vertical unit flows. Linear superposition makes angle sweeps inexpensive. Surface tangential velocity follows the sheet jump with stationary interior flow. Pressure uses Bernoulli and the optional Kármán-Tsien correction. The velocity display uses incompressible velocities, analytic near-panel kernels and a distant-panel expansion. The pressure view uses the selected pressure correction. No volume CFD mesh is generated.

The boundary-layer march starts from the signed-velocity stagnation region. The laminar calculation integrates Thwaites’ relation. A simplified e^N envelope, Michel transition, a user trip or a laminar separation indicator can initiate the Head entrainment march with a Ludwieg-Tillmann friction closure. Laminar separation is treated as immediate transition and reattachment. The turbulent shape-factor threshold is 2.4. This is a heuristic indicator.

A Squire-Young extrapolation uses the last attached station on each branch, omitting the aft 1.5% chord to reduce sharp-wedge artefacts. If turbulent separation is indicated at or after x/c = 0.95, the drag estimate carries a caution. Earlier separation, an unusable stagnation point, turning off the boundary layer or passing the local sonic limit suppresses assembly CD and L/D. The app sums contributions from different surfaces without modelling interacting wakes. Drag and efficiency are rough screening estimates.

### Transition and displacement feedback

The simplified envelope uses equations 1 to 4 of the Stuttgart reference below. The local shape factor sets a critical momentum-thickness Reynolds number and a spatial amplification rate. Accumulation starts above that threshold by trapezoidal integration along each branch. There is no circular smoothing correction at onset. The first panel meeting Ncrit starts the turbulent march. The reported final N is the accumulated value at the last laminar calculation, even when a trip or the Michel criterion controls transition. Thwaites λ ≤ −0.09 triggers the laminar separation assumption if no other trigger occurred. No separation-bubble length is inferred.

**One-way** evaluates the integral layer on fixed panel velocities. **Iterative displacement** forms a signed mass deficit Uₜ δ* and holds the last attached value beyond each attached branch. A Gaussian filter with standard deviation 1.6% of each local chord regularises the discrete derivative along the surface. A uniform source sheet on every panel represents σ = d(Uₜ δ*)/ds. Analytic angle integrals provide the interior forcing. The vortex strengths are corrected with the existing factored system and Kutta conditions. The changed surface speeds feed a new boundary-layer march. This procedure allows Reynolds number and trips to change pressure, lift and moment.

The source update starts with relaxation 0.35 and reduces it on a growing residual, bounded below by 0.13. Success requires the maximum unrelaxed change in σ/V∞ to fall below 0.0005 after at least two updates. The default limit is 32 checks. Unusable stagnation points, excessive slopes, sonic flow and exhaustion of the iteration budget interrupt the iteration. Incomplete points carry a reason and are omitted from performance curves. High-incidence results remain uncertain even after numerical convergence. Recheck with finer panels and compare the event locations as well as CL and CD.

These methods support preliminary low-speed comparisons. The low-speed model lacks resolved wakes and a wake displacement sheet, rigorous viscous interaction through slots, shear contributions to lift and moment, full stability analysis, shock resolution, resolved separation bubbles and a post-stall model. The friction integral is a separate diagnostic and should not be added to profile drag. The solver cannot predict maximum lift or reproduce full MSES capability. Compare high-lift designs with appropriate CFD and measurements before making design decisions.

## Reproducible checks

The automated checks are in `verify.js`. The recorded output is in `verification.txt`. They exercise symmetry, a conformal-map solution, load and reference conventions, convergence, interference, element ordering, rigid rotation, mirrored bodies, file formats, sweeps, shape fitting, field evaluation, transition sensitivity, displacement residuals, trip handling, both separation indicators, polar replay, CSV completeness, invalid cases and the bundled worker.

For the symmetric Joukowski test, map a circle centred at −0.1 with radius 1.1 through z = ζ + 1/ζ. At 5° and Mach zero the exact lift is 8πR sin(α)/c = 0.5973989. The 220-panel pressure integral gives 0.5974905. This is an accuracy check for a single inviscid solution.

### One-way panel refinement at 3° and Mach zero

| Geometry | CL at 60 panels per element | CL at 100 | CL at 160 |
| --- | ---: | ---: | ---: |
| Single NACA 2412 | 0.621364 | 0.621395 | 0.621400 |
| Main and flap | 1.613465 | 1.612892 | 1.612677 |
| Slat, main and flap | 1.678347 | 1.677880 | 1.677711 |
| Slat, main, vane and flap | 2.221688 | 2.220918 | 2.220643 |

These example presets use different component dimensions. Compare the columns within each row to assess numerical refinement.

### External CFD comparison

The original one-way TMR comparison case uses the [Turbulence Modeling Resource modified NACA 0012](https://tmbwg.github.io/turbmodels/naca0012_val.html) at Re = 6 million and Mach 0.15. The table compares the independent 200-panel result with the published [CFL3D Spalart-Allmaras RANS values](https://tmbwg.github.io/turbmodels/naca0012_val_sa.html). MultiElementAirfoil trips both sides at 1% local chord as an approximation to mostly turbulent flow.

| Incidence | MultiElementAirfoil CL | CFL3D CL | Difference in lift | MultiElementAirfoil CD estimate | CFL3D CD |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0° | 0.0000 | Approx. 0 | Undefined relative to zero | 0.00817 | 0.00819 |
| 10° | 1.2254 | 1.0909 | +12.3% | 0.01187, late separation flag | 0.01231 |
| 15° | 1.8427 | 1.5461 | +19.2% | Withheld | 0.02124 |

Repeating the 200-panel test with iterative displacement, Ncrit 9 and the same trips gives the following comparison. See `examples/TMR0012_viscous.csv`.

| Incidence | Iterative CL | CFL3D CL | Lift difference | Iterative CD | CFL3D CD | Drag difference |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0° | 0.0000 | Approx. 0 | Undefined | 0.00812 | 0.00819 | −0.8% |
| 10° | 1.1647 | 1.0909 | +6.8% | 0.01147 | 0.01231 | −6.8% |
| 15° | 1.7433 | 1.5461 | +12.8% | 0.01872 | 0.02124 | −11.9% |

At 15°, the upper surface triggered the immediate transition assumption at laminar separation near 0.006 chord and flagged turbulent separation near 0.967 chord. Treat the result as diagnostic. This comparison uses the existing reference coefficients and geometry in `examples.js`. It does not validate free transition or the location of separation.

Differences are relative to the CFD reference. This comparison demonstrates the limits of attached-flow lift at higher incidence. The RANS results are model predictions. No multi-element wind-tunnel validation has been performed. Do not apply these percentage differences as correction factors to other airfoils.

## Source and examples

The standalone HTML needs no build step. To modify and check it, use Python 3 and Node.js 18 or newer from this directory. There are no npm or pip dependencies.

```sh
python3 build.py
node verify.js
node examples.js
```

On Windows, `py build.py` also works with the Python launcher. The build script combines the HTML template, stylesheet, solver, studies, worker, interface, plotting, design and file modules into `dist/index.html`. The example generator creates input JSON files, a DAT profile, a blade file and CSV sweeps in `examples/`.

For scripted use from Node.js, require the solver and study modules directly.

```js
const F = require('./solver.js')
const S = require('./studies.js')
const c = F.preset('three')
c.alpha = 3
c.mach = 0.12
c.re = 2e6
F.rig(c, 2, 1, 0.022, 0.02)
const result = F.solve(c)
console.log(result.cl, result.cm, result.cd, result.warnings, result.cautions)
const sweep = S.sweep(c, { key: 'alpha', k: 2, start: -4, end: 12, step: 1 })
console.table(sweep.rows.map(p => ({ alpha: p.alpha, CL: p.cl, CD: p.cd })))
const study = S.viscousPolar(c, {
  start: -2, end: 8, step: 1, re: [1e6, 2e6], mode: 'both',
  transition: 'en', ncrit: 9, coupled: true, maxIter: 32,
  trips: c.elements.map(() => ({U: 0.05, L: 0.1}))
})
console.table(study.rows.map(({re, tripped, alpha, cl, cd, solved}) =>
  ({re, tripped, alpha, cl: solved ? cl : null, cd, solved})))
const table = S.viscousTable(study)
```

Here the indices are zero-based. The rigging function takes the moving index, reference index, overlap and gap in reference-chord units. Sweep variables `gap` and `overlap` use percentages in the studies module, matching the interface.

## Method references

- [Stuttgart, simplified transition envelope](https://www.iag.uni-stuttgart.de/dateien/pdf/arbeitsgruppe-laminarwindkanal/stab96.pdf#page=5), equations 1 to 4.
- [TU Delft, A review of aerodynamic flow models](https://repository.tudelft.nl/file/File_09f57149-17a5-4084-a1e5-60b0269c3978#page=48), section 4.8 on representing displacement by source sheets. The filter, relaxation and stopping rules here are implementation choices.
- [Virginia Tech, Vortex Panel Method](https://www.engapplets.vt.edu/fluids/vpm/vpminfo.html) for piecewise-linear vortex sheets and trailing-edge conditions.
- [Integral boundary-layer formulation](https://elth.ucv.ro/fisiere/anale/2011/14.pdf) for Head entrainment, turbulent skin friction and the Squire-Young extrapolation.
- [Thwaites and Head methods](https://oiccpress.com/ijeee/article/download/9429/10466?inline=1) for the laminar integral and transition assumptions.
- [M. Drela, A User’s Guide to MSES 3.05](https://web.mit.edu/drela/Public/web/mses/mses.pdf) for blade file conventions and original program scope.
