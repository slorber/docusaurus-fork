/**
 * Copyright (c) Facebook, Inc. and its affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * An error in the user's content, with a message explaining how to fix it.
 */
export class ContentError extends Error {
  // Read by the bundlers, to only print the message
  // See https://github.com/webpack/webpack/blob/main/lib/errors/ModuleBuildError.js
  hideStack = true;
}
