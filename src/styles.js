export const SCOPED_CSS = `
.kcsa-root {
  box-sizing: border-box;
  height: 100%;
  width: 100%;
  overflow-y: auto;
  background: radial-gradient(ellipse 80% 50% at 50% -15%, rgba(56, 189, 248, 0.13), transparent),
              #080f1d;
  color: #e2e8f0;
  font-family: "PingFang SC", "Microsoft YaHei", "Hiragino Kaku Gothic ProN", "Yu Gothic", system-ui, sans-serif;
  font-size: 13px;
  line-height: 1.5;
  position: relative;
}
.kcsa-root *, .kcsa-root *::before, .kcsa-root *::after {
  box-sizing: border-box;
}
.kcsa-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(8, 15, 29, 0.9);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(51, 65, 85, 0.7);
  padding: 10px 16px;
}
.kcsa-header-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.kcsa-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.kcsa-logo {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(245, 158, 11, 0.18));
  border: 1px solid rgba(56, 189, 248, 0.4);
  font-size: 18px;
}
.kcsa-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: #f8fafc;
}
.kcsa-subtitle {
  margin: 0;
  font-size: 11px;
  color: #94a3b8;
}
.kcsa-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.kcsa-select, .kcsa-input {
  background: rgba(15, 23, 42, 0.88);
  color: #e2e8f0;
  border: 1px solid rgba(51, 65, 85, 0.9);
  border-radius: 9px;
  padding: 6px 10px;
  font-size: 12px;
  outline: none;
}
.kcsa-select:focus, .kcsa-input:focus {
  border-color: rgba(56, 189, 248, 0.7);
}
.kcsa-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: 9px;
  border: 1px solid rgba(51, 65, 85, 0.9);
  background: rgba(30, 41, 59, 0.75);
  color: #cbd5e1;
  padding: 6px 11px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
  text-decoration: none;
}
.kcsa-btn:hover {
  background: rgba(51, 65, 85, 0.9);
  color: #fff;
}
.kcsa-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.kcsa-btn-primary {
  border: none;
  background: linear-gradient(90deg, #0ea5e9, #06b6d4);
  color: #082f49;
  font-weight: 700;
}
.kcsa-btn-primary:hover {
  filter: brightness(1.1);
  color: #082f49;
}
.kcsa-btn-amber {
  border-color: rgba(245, 158, 11, 0.45);
  background: rgba(245, 158, 11, 0.14);
  color: #fcd34d;
}
.kcsa-btn-amber:hover {
  background: rgba(245, 158, 11, 0.25);
  color: #fef3c7;
}
.kcsa-btn-emerald {
  border-color: rgba(16, 185, 129, 0.4);
  background: rgba(16, 185, 129, 0.13);
  color: #6ee7b7;
}
.kcsa-btn-active {
  border-color: rgba(56, 189, 248, 0.65);
  background: rgba(14, 165, 233, 0.22);
  color: #bae6fd;
}
.kcsa-progress-wrap {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid rgba(56, 189, 248, 0.2);
}
.kcsa-progress-head {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #7dd3fc;
  margin-bottom: 5px;
}
.kcsa-progress-track {
  height: 5px;
  border-radius: 99px;
  background: rgba(30, 41, 59, 0.95);
  overflow: hidden;
}
.kcsa-progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #38bdf8, #22d3ee, #fbbf24);
  transition: width 0.25s ease;
}
.kcsa-main {
  max-width: 1280px;
  margin: 0 auto;
  padding: 14px 16px 76px;
}
.kcsa-banner {
  margin-bottom: 12px;
  padding: 9px 12px;
  border-radius: 10px;
  font-size: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.kcsa-banner-info {
  background: rgba(14, 165, 233, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #bae6fd;
}
.kcsa-banner-err {
  background: rgba(244, 63, 94, 0.14);
  border: 1px solid rgba(244, 63, 94, 0.4);
  color: #fecdd3;
}
.kcsa-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}
@media (max-width: 720px) {
  .kcsa-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
.kcsa-stat-card {
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid rgba(51, 65, 85, 0.75);
  border-radius: 12px;
  padding: 11px 14px;
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;
  color: inherit;
}
.kcsa-stat-card:hover { border-color: rgba(100, 116, 139, 0.9); }
.kcsa-stat-card.active {
  border-color: rgba(56, 189, 248, 0.65);
  background: rgba(12, 74, 110, 0.32);
}
.kcsa-stat-card.active-amber {
  border-color: rgba(245, 158, 11, 0.65);
  background: rgba(120, 53, 15, 0.25);
}
.kcsa-stat-label { font-size: 11px; color: #94a3b8; }
.kcsa-stat-num { font-size: 21px; font-weight: 700; margin-top: 2px; color: #f8fafc; }
.kcsa-stat-sub { font-size: 11px; font-weight: 400; color: #94a3b8; margin-left: 4px; }
.kcsa-toolbar {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(51, 65, 85, 0.75);
  border-radius: 12px;
  padding: 10px 12px;
  margin-bottom: 14px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.kcsa-toolbar-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.kcsa-search {
  flex: 1;
  min-width: 190px;
}
.kcsa-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.kcsa-pill {
  border: 1px solid rgba(51, 65, 85, 0.7);
  background: rgba(30, 41, 59, 0.6);
  color: #94a3b8;
  border-radius: 7px;
  padding: 3px 9px;
  font-size: 11px;
  cursor: pointer;
}
.kcsa-pill.active {
  background: rgba(14, 165, 233, 0.22);
  border-color: rgba(56, 189, 248, 0.55);
  color: #bae6fd;
}
.kcsa-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
  gap: 12px;
}
.kcsa-compact-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 8px;
}
.kcsa-card {
  background: rgba(15, 23, 42, 0.75);
  border: 1px solid rgba(51, 65, 85, 0.75);
  border-radius: 13px;
  overflow: hidden;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.kcsa-card:hover {
  transform: translateY(-2px);
  border-color: rgba(56, 189, 248, 0.55);
  box-shadow: 0 12px 28px rgba(2, 12, 27, 0.65);
}
.kcsa-portrait {
  position: relative;
  height: 205px;
  background-color: #0b1426;
  background-image:
    linear-gradient(rgba(56, 189, 248, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(56, 189, 248, 0.04) 1px, transparent 1px);
  background-size: 22px 22px;
  border-bottom: 1px solid rgba(51, 65, 85, 0.6);
  overflow: hidden;
}
.kcsa-portrait img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  padding: 6px;
  display: block;
}
.kcsa-badge-tl {
  position: absolute;
  top: 7px;
  left: 7px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.kcsa-badge-tr {
  position: absolute;
  top: 7px;
  right: 7px;
  display: flex;
  gap: 4px;
}
.kcsa-tag {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 700;
}
.kcsa-tag-cg { background: rgba(245, 158, 11, 0.92); color: #0f172a; }
.kcsa-tag-voice { background: rgba(56, 189, 248, 0.88); color: #082f49; }
.kcsa-tag-new { background: rgba(244, 63, 94, 0.92); color: #fff; }
.kcsa-tag-stype { background: rgba(15, 23, 42, 0.85); color: #cbd5e1; border: 1px solid rgba(71, 85, 105, 0.8); }
.kcsa-tag-soft { background: rgba(30, 41, 59, 0.9); color: #cbd5e1; font-weight: 500; }
.kcsa-tag-season { background: rgba(245, 158, 11, 0.14); color: #fcd34d; font-weight: 500; }
.kcsa-play-fab {
  position: absolute;
  right: 8px;
  bottom: 8px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(56, 189, 248, 0.5);
  background: rgba(8, 15, 29, 0.85);
  color: #7dd3fc;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
}
.kcsa-play-fab:hover, .kcsa-play-fab.playing {
  background: #38bdf8;
  color: #082f49;
}
.kcsa-card-body {
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.kcsa-card-name-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.kcsa-card-name {
  font-weight: 700;
  font-size: 14px;
  color: #f8fafc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.kcsa-card-date {
  font-size: 10px;
  color: #64748b;
  flex-shrink: 0;
}
.kcsa-compact-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border-radius: 10px;
  border: 1px solid rgba(51, 65, 85, 0.75);
  background: rgba(15, 23, 42, 0.72);
  cursor: pointer;
}
.kcsa-compact-row:hover { border-color: rgba(56, 189, 248, 0.55); }
.kcsa-compact-thumb {
  width: 42px;
  height: 42px;
  border-radius: 7px;
  object-fit: cover;
  object-position: top;
  background: #020617;
  border: 1px solid rgba(51, 65, 85, 0.8);
}
.kcsa-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(2, 6, 23, 0.82);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
}
.kcsa-modal {
  width: 100%;
  max-width: 1060px;
  height: min(90vh, 760px);
  max-height: calc(100vh - 28px);
  background: #0b1324;
  border: 1px solid rgba(71, 85, 105, 0.8);
  border-radius: 15px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.75);
}
.kcsa-modal.kcsa-modal-sm {
  height: auto;
  max-height: calc(100vh - 32px);
}
.kcsa-modal-head {
  flex-shrink: 0;
  padding: 11px 16px;
  background: rgba(15, 23, 42, 0.9);
  border-bottom: 1px solid rgba(51, 65, 85, 0.75);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.kcsa-remodel-bar {
  flex-shrink: 0;
  padding: 7px 16px;
  background: rgba(2, 6, 23, 0.65);
  border-bottom: 1px solid rgba(51, 65, 85, 0.7);
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
}
.kcsa-modal-body {
  display: grid;
  grid-template-columns: 7fr 5fr;
  grid-template-rows: minmax(0, 1fr);
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.kcsa-cg-pane {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  border-right: 1px solid rgba(51, 65, 85, 0.7);
}
.kcsa-cg-bar {
  flex-shrink: 0;
  padding: 8px 12px;
  background: rgba(15, 23, 42, 0.65);
  border-bottom: 1px solid rgba(51, 65, 85, 0.7);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.kcsa-cg-canvas {
  flex: 1;
  min-height: 0;
  overflow: auto;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
}
.kcsa-cg-footer {
  flex-shrink: 0;
  position: relative;
  z-index: 2;
  padding: 7px 12px;
  border-top: 1px solid rgba(51, 65, 85, 0.75);
  background: #070e1c;
  font-size: 11px;
  color: #94a3b8;
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}
.kcsa-bg-naval {
  background-color: #0b1426;
  background-image:
    linear-gradient(rgba(56, 189, 248, 0.04) 1px, transparent 1px),
    linear-gradient(90deg, rgba(56, 189, 248, 0.04) 1px, transparent 1px);
  background-size: 24px 24px;
}
.kcsa-bg-checker {
  background-color: #131c2e;
  background-image:
    linear-gradient(45deg, #1b2740 25%, transparent 25%),
    linear-gradient(-45deg, #1b2740 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, #1b2740 75%),
    linear-gradient(-45deg, transparent 75%, #1b2740 75%);
  background-size: 18px 18px;
  background-position: 0 0, 0 9px, 9px -9px, -9px 0;
}
.kcsa-bg-light { background: #e2e8f0; }
.kcsa-compare-side {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: minmax(0, 1fr);
  gap: 12px;
  width: 100%;
  height: 100%;
  min-height: 0;
  align-items: center;
}
.kcsa-compare-box {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}
.kcsa-compare-box img {
  max-height: 100%;
  max-width: 100%;
  object-fit: contain;
}
.kcsa-voice-pane {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: rgba(15, 23, 42, 0.4);
}
.kcsa-voice-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
@media (max-width: 860px) {
  .kcsa-modal-body {
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
  .kcsa-cg-pane {
    height: auto;
    flex-shrink: 0;
    border-right: none;
    border-bottom: 1px solid rgba(51, 65, 85, 0.7);
  }
  .kcsa-cg-canvas {
    height: 320px;
    flex: none;
  }
  .kcsa-voice-pane {
    height: auto;
    flex-shrink: 0;
    overflow: visible;
  }
  .kcsa-voice-list {
    overflow: visible;
  }
}
.kcsa-voice-card {
  border: 1px solid rgba(51, 65, 85, 0.85);
  background: rgba(15, 23, 42, 0.78);
  border-radius: 10px;
  padding: 10px 12px;
}
.kcsa-voice-card.playing {
  border-color: rgba(56, 189, 248, 0.65);
  background: rgba(12, 74, 110, 0.3);
}
.kcsa-quote-box {
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 7px;
  background: rgba(2, 6, 23, 0.55);
  font-size: 12px;
  line-height: 1.55;
}
.kcsa-mini-player {
  position: fixed;
  right: 16px;
  bottom: 14px;
  z-index: 60;
  display: flex;
  align-items: center;
  gap: 10px;
  background: rgba(2, 6, 23, 0.94);
  border: 1px solid rgba(56, 189, 248, 0.45);
  border-radius: 13px;
  padding: 8px 12px;
  box-shadow: 0 10px 32px rgba(0, 0, 0, 0.7);
}
.kcsa-dot-cg {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #fbbf24;
  display: inline-block;
}
.kcsa-dot-voice {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #38bdf8;
  display: inline-block;
}
`;
