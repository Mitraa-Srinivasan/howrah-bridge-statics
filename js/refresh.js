/**
 * Indirection for the top-level render function.
 *
 * Views need to trigger a full redraw (a click in the builder, a slider drag),
 * and main.js needs to import those views to draw them. Importing main.js back
 * from a view would be a cycle, so main.js registers its renderer here instead
 * and the views call through this module.
 */
let _render = () => {};
let _renderPanel = () => {};

export function setRenderer(fn) { _render = fn; }
export function setPanelRenderer(fn) { _renderPanel = fn; }
export function render() { _render(); }
export function renderPanel() { _renderPanel(); }
