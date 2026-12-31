/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
import {visit} from 'unist-util-visit';
import {removedAdmonitionReplacements} from './removedAdmonitions';
import type {Paragraph, Root} from 'mdast';
import type {ContainerDirective} from 'mdast-util-directive';
import type {Point} from 'unist';

type LegacyAdmonitionTitle = {directive: ContainerDirective; hint: string};

/**
 * Finds the admonitions using the legacy ":::note Title" syntax.
 * Remark parses them as regular paragraphs, not as directives.
 */
// TODO Docusaurus v5: remove this migration hint
export function findLegacyAdmonitionTitles({
  tree,
  source,
  admonitionKeywords,
}: {
  tree: Root;
  source: string;
  admonitionKeywords: string[];
}): LegacyAdmonitionTitle[] {
  if (admonitionKeywords.length === 0) {
    return [];
  }

  function getSupportedName(name: string): string | undefined {
    return admonitionKeywords.includes(name)
      ? name
      : removedAdmonitionReplacements[name];
  }

  const legacyTitles: LegacyAdmonitionTitle[] = [];
  visit(tree, 'paragraph', (paragraph) => {
    findTitledDirectiveLines(paragraph, source).forEach(({name, offset}) => {
      const supportedName = getSupportedName(name);
      if (supportedName) {
        legacyTitles.push({
          directive: createDirective(name, getPoint(source, offset)),
          hint: `admonition titles must be wrapped in brackets, use :::${supportedName}[Your title] instead`,
        });
      }
    });
  });
  return legacyTitles;
}

// Reads the source because text nodes lose the "\" of an escaped "\:::note",
// and the emoji plugin removes their position
function findTitledDirectiveLines(
  paragraph: Paragraph,
  source: string,
): {name: string; offset: number}[] {
  const startOffset = paragraph.position?.start.offset;
  const endOffset = paragraph.position?.end.offset;
  if (startOffset === undefined || endOffset === undefined) {
    return [];
  }
  return source
    .slice(startOffset, endOffset)
    .matchAll(/(?<=^[ \t>]*):{3,}(?<name>[^\s:[{]+)[ \t]+\S/gm)
    .map((match) => ({
      name: match.groups!.name!,
      offset: startOffset + match.index,
    }))
    .filter(({offset}) => isParagraphText(paragraph, offset))
    .toArray();
}

// Excludes multi-line inline code, MDX expressions, JSX attributes...
function isParagraphText(paragraph: Paragraph, offset: number): boolean {
  return !paragraph.children.some(
    ({type, position}) =>
      type !== 'text' &&
      position &&
      position.start.offset! <= offset &&
      offset < position.end.offset!,
  );
}

function getPoint(source: string, offset: number): Point {
  const linesBefore = source.slice(0, offset).split('\n');
  return {
    line: linesBefore.length,
    column: linesBefore.at(-1)!.length + 1,
    offset,
  };
}

function createDirective(name: string, start: Point): ContainerDirective {
  return {
    type: 'containerDirective',
    name,
    attributes: {},
    children: [],
    position: {start, end: start},
  };
}
