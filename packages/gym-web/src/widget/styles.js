/** Every colour and size can be set from the page through the --gym-* variables. */
export const CSS = `
:host {
  --_bg: var(--gym-bg, light-dark(#fff, #0f1c2b));
  --_panel: var(--gym-panel, light-dark(#eef3f8, #1a2c40));
  --_ink: var(--gym-ink, light-dark(#0b2036, #fff));
  --_muted: var(--gym-muted, light-dark(#4b6076, #b4c5d6));
  --_line: var(--gym-line, light-dark(#ccd8e4, #33495f));
  --_accent: var(--gym-accent, #1f7ae0);
  --_on: var(--gym-on-accent, #fff);
  --_neg: var(--gym-negative, #ff5c8a);
  --_r: var(--gym-radius, 8px);
  display: block;
  container-type: inline-size;
  background: var(--_bg);
  color: var(--_ink);
  font: 15px/1.45 var(--gym-font, system-ui, sans-serif);
  border-radius: var(--_r);
  overflow: hidden;
}
:host([hidden]) {
  display: none;
}
* {
  box-sizing: border-box;
  min-width: 0;
}
p {
  margin: 0;
}
[hidden] {
  display: none !important;
}
button,
select,
input,
textarea {
  font: inherit;
  color: inherit;
}
button,
select,
.seed {
  min-height: 40px;
  padding: 0 12px;
  border: 1px solid var(--_line);
  border-radius: var(--_r);
  background: var(--_panel);
}
select,
.seed {
  font-size: 16px;
}
button {
  cursor: pointer;
}
button:hover {
  border-color: var(--_accent);
}
button[aria-pressed='true'],
button.main {
  background: var(--_accent);
  border-color: var(--_accent);
  color: var(--_on);
  font-weight: 600;
}
:focus-visible {
  outline: 3px solid var(--_accent);
  outline-offset: 2px;
}
.stage {
  position: relative;
  height: var(--gym-height, 380px);
  background: var(--_panel);
}
canvas {
  display: block;
  width: 100%;
}
.gl {
  height: 100%;
  touch-action: pan-y;
  cursor: grab;
}
.load {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  gap: 10px;
  text-align: center;
  padding: 16px;
  background: var(--_panel);
}
.load.in {
  position: static;
  padding: 24px;
}
progress {
  width: 200px;
  height: 6px;
  accent-color: var(--_accent);
  margin: auto;
}
.file input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
}
.file span {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 16px;
  border-radius: var(--_r);
  background: var(--_accent);
  color: var(--_on);
  font-weight: 600;
  cursor: pointer;
}
.file input:focus-visible + span {
  outline: 3px solid var(--_ink);
  outline-offset: 2px;
}
.hud {
  display: flex;
  gap: 18px;
  padding: 8px 12px;
  font-variant-numeric: tabular-nums;
}
.stage .hud {
  position: absolute;
  left: 10px;
  bottom: 10px;
  pointer-events: none;
  background: color-mix(in srgb, var(--_bg) 86%, transparent);
  border-radius: var(--_r);
}
.hud b {
  display: block;
  font-size: 18px;
  line-height: 1.15;
}
.hud span {
  font-size: 13px;
  color: var(--_muted);
}
.hud .end {
  align-self: center;
  color: var(--_ink);
  font-weight: 600;
}
.cam {
  position: absolute;
  right: 10px;
  top: 10px;
  display: flex;
  gap: 6px;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 10px 12px;
  border-bottom: 1px solid var(--_line);
}
.bar label {
  display: flex;
  gap: 6px;
  align-items: center;
  color: var(--_muted);
}
.bar label > * {
  color: var(--_ink);
}
.seed {
  width: 92px;
}
.panels {
  display: grid;
  gap: 20px;
  padding: 14px 12px 16px;
}
.panels:empty {
  display: none;
}
@container (min-width:720px) {
  .panels {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .panels > :only-child {
    grid-column: 1/-1;
  }
}
.panels section {
  display: grid;
  gap: 8px;
  align-content: start;
}
h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
h3 small {
  font-weight: 400;
  font-size: 13px;
  color: var(--_muted);
}
textarea {
  width: 100%;
  min-height: 190px;
  font:
    13px/1.5 ui-monospace,
    monospace;
  font-size: max(13px, var(--gym-code-size, 13px));
  background: var(--_panel);
  border: 1px solid var(--_line);
  border-radius: var(--_r);
  padding: 10px;
  white-space: pre;
  overflow: auto;
  resize: vertical;
}
.err {
  color: var(--_neg);
}
.err:empty {
  display: none;
}
.pick {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.act {
  display: grid;
  grid-template-columns: minmax(0, 9em) minmax(0, 1fr) 3.4em;
  gap: 8px;
  align-items: center;
  min-height: 30px;
}
.act input {
  width: 100%;
  accent-color: var(--_accent);
}
.act output {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.g {
  font-size: 13px;
  color: var(--_muted);
  margin-top: 4px;
}
.rows {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 0 20px;
}
.rows div {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  border-bottom: 1px solid var(--_line);
  padding: 2px 0;
}
.rows b {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}
.cells {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(18px, 1fr));
  gap: 2px;
}
.cells i {
  height: 18px;
  border-radius: 3px;
  background: var(--_panel);
  cursor: pointer;
}
.cells .on {
  outline: 2px solid var(--_ink);
}
.net {
  height: 190px;
  background: var(--_panel);
  border-radius: var(--_r);
  color: var(--_accent);
}
.chart {
  height: 100px;
  background: var(--_panel);
  border-radius: var(--_r);
  color: var(--_accent);
}
`;
