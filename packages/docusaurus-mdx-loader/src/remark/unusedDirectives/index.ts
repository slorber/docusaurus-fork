/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */
import path from 'node:path';
import process from 'node:process';
import {visit} from 'unist-util-visit';
import logger from '@docusaurus/logger';
import {toMessageRelativeFilePath, posixPath} from '@docusaurus/utils';
import {formatNodePositionExtraMessage, transformNode} from '../utils';
import {findLegacyAdmonitionTitles} from './legacyAdmonitionTitles';
import {removedAdmonitionReplacements} from './removedAdmonitions';
import type {Root} from 'mdast';
import type {Parent} from 'unist';
import type {Transformer, Processor, Plugin} from 'unified';
import type {Directives, TextDirective} from 'mdast-util-directive';
import type {MarkdownConfig} from '@docusaurus/types';

type DirectiveType = Directives['type'];

const directiveTypes: DirectiveType[] = [
  'containerDirective',
  'leafDirective',
  'textDirective',
];

const directivePrefixMap: {[key in DirectiveType]: string} = {
  textDirective: ':',
  leafDirective: '::',
  containerDirective: ':::',
};

function formatDirectiveName(directive: Directives) {
  const prefix = directivePrefixMap[directive.type];
  if (!prefix) {
    throw new Error(
      `unexpected, no prefix found for directive of type ${directive.type}`,
    );
  }
  // To simplify we don't display the eventual label/props of directives
  return `${prefix}${directive.name}`;
}

type UnusedDirective = {directive: Directives; hint?: string};

function getRemovedAdmonitionHint(directive: Directives): string | undefined {
  const replacement =
    directive.type === 'containerDirective'
      ? removedAdmonitionReplacements[directive.name]
      : undefined;
  return replacement
    ? `the :::${directive.name} admonition has been removed in Docusaurus v4, use :::${replacement} instead`
    : undefined;
}

function formatUnusedDirectiveMessage({directive, hint}: UnusedDirective) {
  const name = formatDirectiveName(directive);
  const position = formatNodePositionExtraMessage(directive);
  return `- ${name}${position}${hint ? ` - ${hint}` : ''}`;
}

function formatUnusedDirectivesMessage({
  unusedDirectives,
  filePath,
}: {
  unusedDirectives: UnusedDirective[];
  filePath: string;
}): string {
  const supportUrl = 'https://github.com/meta/docusaurus/pull/9394';
  const customPath = posixPath(path.relative(process.cwd(), filePath));
  const warningTitle = logger.interpolate`Docusaurus found ${unusedDirectives.length} unused Markdown directives in file path=${customPath}`;
  const customSupportUrl = logger.interpolate`url=${supportUrl}`;
  const warningMessages = unusedDirectives
    .map(formatUnusedDirectiveMessage)
    .join('\n');

  return `${warningTitle}
${warningMessages}
Your content might render in an unexpected way. Visit ${customSupportUrl} to find out why and how to fix it.`;
}

export type PluginOptions = {
  onUnusedMarkdownDirectives: MarkdownConfig['hooks']['onUnusedMarkdownDirectives'];
  admonitionKeywords: string[];
};

type ReportUnusedDirectives = (params: {
  sourceFilePath: string;
  unusedDirectives: UnusedDirective[];
}) => void;

function createReporter(
  onUnusedMarkdownDirectives: PluginOptions['onUnusedMarkdownDirectives'],
): ReportUnusedDirectives {
  if (typeof onUnusedMarkdownDirectives === 'string') {
    const extraHelp =
      onUnusedMarkdownDirectives === 'throw'
        ? logger.interpolate`\nTo ignore this error, use the code=${'siteConfig.markdown.hooks.onUnusedMarkdownDirectives'} option.`
        : '';
    return ({sourceFilePath, unusedDirectives}) => {
      const relativePath = toMessageRelativeFilePath(sourceFilePath);
      logger.report(onUnusedMarkdownDirectives)`${formatUnusedDirectivesMessage(
        {
          unusedDirectives,
          filePath: relativePath,
        },
      )}${extraHelp}`;
    };
  } else {
    return ({sourceFilePath, unusedDirectives}) => {
      onUnusedMarkdownDirectives({
        sourceFilePath: toMessageRelativeFilePath(sourceFilePath),
        directives: unusedDirectives.map(({directive}) => directive),
      });
    };
  }
}

function isTextDirective(directive: Directives): directive is TextDirective {
  return directive.type === 'textDirective';
}

// A simple text directive is one without any label/props
function isSimpleTextDirective(
  directive: Directives,
): directive is TextDirective {
  if (isTextDirective(directive)) {
    // Attributes in MDAST = Directive props
    const hasAttributes =
      directive.attributes && Object.keys(directive.attributes).length > 0;
    // Children in MDAST = Directive label
    const hasChildren = directive.children.length > 0;
    return !hasAttributes && !hasChildren;
  }
  return false;
}

function transformSimpleTextDirectiveToString(textDirective: Directives) {
  transformNode(textDirective, {
    type: 'text',
    value: `:${textDirective.name}`, // We ignore label/props on purpose here
  });
}

function isUnusedDirective(directive: Directives) {
  // If directive data is set (notably hName/hProperties set by admonitions)
  // this usually means the directive has been handled by another plugin
  return !directive.data;
}

const plugin: Plugin<PluginOptions[], Root> = function plugin(
  this: Processor,
  options,
): Transformer<Root> {
  const reportUnusedDirectives = createReporter(
    options.onUnusedMarkdownDirectives,
  );

  return (tree, file) => {
    const unusedDirectives: UnusedDirective[] = [];

    // @ts-expect-error: TODO fix type
    visit<Parent, Directives>(tree, directiveTypes, (directive: Directives) => {
      // If directive data is set (hName/hProperties set by admonitions)
      // this usually means the directive has been handled by another plugin
      if (isUnusedDirective(directive)) {
        if (isSimpleTextDirective(directive)) {
          transformSimpleTextDirectiveToString(directive);
        } else {
          unusedDirectives.push({
            directive,
            hint: getRemovedAdmonitionHint(directive),
          });
        }
      }
    });

    // We only process unused directives for the client compiler
    // This avoids emitting duplicate errors/warnings in prod mode
    // Note: the client compiler is used in both dev/prod modes
    // Also: the client compiler is what gets used when using crossCompilerCache
    if (file.data.compilerName !== 'client') {
      return;
    }

    unusedDirectives.push(
      ...findLegacyAdmonitionTitles({
        tree,
        source: file.toString(),
        admonitionKeywords: options.admonitionKeywords,
      }),
    );

    if (unusedDirectives.length > 0) {
      reportUnusedDirectives({sourceFilePath: file.path!, unusedDirectives});
    }
  };
};

export default plugin;
