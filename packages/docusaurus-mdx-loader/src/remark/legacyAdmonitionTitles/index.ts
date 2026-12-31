/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
import {visit} from 'unist-util-visit';
import logger from '@docusaurus/logger';
import {toMessageRelativeFilePath} from '@docusaurus/utils';
import {ContentError} from '../../contentError';
import {removedAdmonitionReplacements} from '../admonitions/removedAdmonitions';
import type {Paragraph, Root} from 'mdast';
import type {Plugin} from 'unified';

type LegacyTitle = {line: number; current: string; replacement: string};

export type PluginOptions = {admonitionKeywords: string[]};

/**
 * Throws for admonitions using the legacy ":::note Title" syntax.
 * Remark parses them as regular paragraphs, not as directives.
 */
// TODO Docusaurus v5: remove this migration error
const plugin: Plugin<PluginOptions[], Root> = function plugin({
  admonitionKeywords,
}) {
  return (tree, file) => {
    const legacyTitles = findLegacyTitles({
      tree,
      source: file.toString(),
      admonitionKeywords,
    });
    if (legacyTitles.length > 0) {
      throw new ContentError(
        formatErrorMessage({legacyTitles, filePath: file.path}),
      );
    }
  };
};

function formatErrorMessage({
  legacyTitles,
  filePath,
}: {
  legacyTitles: LegacyTitle[];
  filePath: string;
}): string {
  const relativePath = toMessageRelativeFilePath(filePath);
  const replacements = legacyTitles
    .map(
      ({line, current, replacement}) =>
        logger.interpolate`- Line ${line}: use code=${replacement} instead of code=${current}`,
    )
    .join('\n');
  return logger.interpolate`Admonition titles must be wrapped in brackets in file path=${relativePath}
${replacements}
To keep using titles without brackets, set the code=${'siteConfig.markdown.mdx1Compat.admonitions'} option to code=${'true'}.`;
}

function findLegacyTitles({
  tree,
  source,
  admonitionKeywords,
}: {
  tree: Root;
  source: string;
  admonitionKeywords: string[];
}): LegacyTitle[] {
  function getSupportedName(name: string): string | undefined {
    return admonitionKeywords.includes(name)
      ? name
      : removedAdmonitionReplacements[name];
  }

  const legacyTitles: LegacyTitle[] = [];
  visit(tree, 'paragraph', (paragraph) => {
    findTitledLines(paragraph, source).forEach(
      ({offset, colons, name, title}) => {
        const supportedName = getSupportedName(name);
        if (supportedName) {
          legacyTitles.push({
            line: source.slice(0, offset).split('\n').length,
            current: `${colons}${name} ${title}`,
            replacement: `${colons}${supportedName}${wrapInBrackets(title)}`,
          });
        }
      },
    );
  });
  return legacyTitles;
}

type TitledLine = {
  offset: number;
  colons: string;
  name: string;
  title: string;
};

// Reads the source because text nodes lose the "\" of an escaped "\:::note"
function findTitledLines(paragraph: Paragraph, source: string): TitledLine[] {
  const startOffset = paragraph.position?.start.offset;
  const endOffset = paragraph.position?.end.offset;
  if (startOffset === undefined || endOffset === undefined) {
    return [];
  }
  return source
    .slice(startOffset, endOffset)
    .matchAll(
      /(?<=^[ \t>]*)(?<colons>:{3,})(?<name>[^\s:[{]+)[ \t]+(?<title>\S.*)$/gm,
    )
    .map(({index, groups}) => ({
      offset: startOffset + index,
      colons: groups!.colons!,
      name: groups!.name!,
      title: groups!.title!.trimEnd(),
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

function wrapInBrackets(title: string): string {
  // ":::note [Title]{.class}" only has an extra space
  const isDirectiveSyntax = /^(?:\[[^\]]*\])?(?:\{.*\})?$/.test(title);
  return isDirectiveSyntax ? title : `[${title}]`;
}

export default plugin;
