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
const IMAGE_FIELD = /image|photo|picture|banner|thumbnail/i;

/** An image field: "image", "heroImage", "bannerImage"… but not "imageAlt". */
export const isImageField = (key) => key === 'src' || (IMAGE_FIELD.test(key) && !/alt/i.test(key));

/**
 * The AEM folder an image URL points into (…/content/dam/<folder>/<file>.jpg…), so the
 * selector can open there with the current image in view, as Universal Editor does.
 */
export function damFolder(url) {
  try {
    const { pathname } = new URL(url);
    return /^(\/content\/dam\/.*?)\/[^/]+\.(?:jpe?g|png|gif|webp|avif|svg|tiff?)(?:\/|$)/i.exec(pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** The image's name as Universal Editor shows it: the asset, not a rendition of it. */
export const fileName = (url) => {
  try {
    const { pathname } = new URL(url);
    // …/hero.jpg/jcr:content/renditions/cq5dam.web.1280.1280.jpeg names a rendition of hero.jpg
    const asset = /^(.*?\/[^/]+\.[a-z0-9]+)\/(?:jcr:content|_jcr_content)\//i.exec(pathname)?.[1] ?? pathname;
    return decodeURIComponent(asset.split('/').filter(Boolean).pop() ?? url);
  } catch {
    return url;
  }
};
