// Studio and the model editor ship the SDK's engine, HTML codecs, validators and shared schemas,
// as Experience Workspace's own form bundles them (da-live deps/da-sc-sdk); build with
// `npm run build:da-sc-sdk`.
export {
  createEngine,
  convertHtmlToJson,
  convertJsonToHtml,
  validateSchema,
  getSharedSchema,
} from '@adobe/da-sc-sdk';
