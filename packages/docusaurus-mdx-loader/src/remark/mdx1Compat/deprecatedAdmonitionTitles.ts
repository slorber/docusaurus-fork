/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
import {visit} from 'unist-util-visit';
import logger from '@docusaurus/logger';
import {toMessageRelativeFilePath} from '@docusaurus/utils';
import {formatNodePositionExtraMessage} from '../utils';
import type {Root} from 'mdast';
import type {ContainerDirective} from 'mdast-util-directive';
import type {Plugin} from 'unified';

/**
 * Warns about the legacy ":::note Title" syntax.
 * The preprocessor also rewrites the lines of code blocks: only the lines
 * parsed as directives are real admonitions.
 */
// TODO Docusaurus v5: remove this deprecation warning
const plugin: Plugin<[], Root> = function plugin() {
  return (tree, file) => {
    const lines = file.data.deprecatedAdmonitionTitleLines ?? [];
    // The client compiler is used in both dev/prod modes
    if (file.data.compilerName !== 'client' || lines.length === 0) {
      return;
    }

    const directives: ContainerDirective[] = [];
    visit(tree, 'containerDirective', (directive: ContainerDirective) => {
      if (directive.position && lines.includes(directive.position.start.line)) {
        directives.push(directive);
      }
    });

    if (directives.length > 0) {
      warnDeprecatedTitles({directives, filePath: file.path});
    }
  };
};

function warnDeprecatedTitles({
  directives,
  filePath,
}: {
  directives: ContainerDirective[];
  filePath: string;
}) {
  const relativePath = toMessageRelativeFilePath(filePath);
  const list = directives
    .map(
      (directive) =>
        `- :::${directive.name}${formatNodePositionExtraMessage(directive)}`,
    )
    .join('\n');

  logger.warn`Docusaurus found ${directives.length} deprecated admonition titles in file path=${relativePath}
${list}
Wrap admonition titles in brackets: use code=${':::note[Your title]'} instead of code=${':::note Your title'}.
To keep using the deprecated syntax without this warning, set code=${'siteConfig.markdown.mdx1Compat.admonitions'} to code=${'true'}.`;
}

export default plugin;
