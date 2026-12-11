/*
 * Copyright 2026 Adobe Systems Incorporated
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
/*
 * Record mode's Outline, from the SDK engine's model tree (as Experience Workspace's form
 * outline, da-live form/tool-panel/outline, reads it). EW lists the groups; Studio lists every
 * field too, so an author can go to any of them and see which have an error.
 */

const isGroup = (node) => node?.kind === 'object' || node?.kind === 'array';

/**
 * The rows: every field of an object; a list's entries that are groups, as "#n Label" (a list
 * of text or numbers is one row, its own).
 */
export function outlineTree(node, index = null) {
  const children = node.kind === 'array'
    ? (node.items ?? [])
      .map((child, i) => ({ child, n: i + 1 }))
      .filter(({ child }) => isGroup(child))
    : (node.children ?? []).map((child) => ({ child, n: null }));
  return {
    pointer: node.pointer,
    label: index ? `#${index} ${node.label}` : node.label,
    children: children.map(({ child, n }) => outlineTree(child, n)),
  };
}

/** Every row's pointer. */
export function rowPointers(tree, out = new Set()) {
  out.add(tree.pointer);
  tree.children.forEach((child) => rowPointers(child, out));
  return out;
}

/** The row a pointer belongs to: its own, or its nearest ancestor's (an entry of a text list). */
export function rowFor(pointer, rows) {
  let p = String(pointer ?? '');
  while (p && !rows.has(p)) p = p.slice(0, p.lastIndexOf('/'));
  return rows.has(p) ? p : null;
}
