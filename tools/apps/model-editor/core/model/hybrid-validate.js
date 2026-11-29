/*
 * SC Model Editor: the save check. The SC SDK decides, except for lists with several models
 * (oneOf of components), which the SDK doesn't support yet and David Nuescheler's engine does:
 * when those are the SDK's only objection, David's engine has the last word.
 */

const onlyOneOf = (issues) => issues.length > 0 && issues.every((i) => i.reason === 'unsupported-composition'
  && (i.details?.keyword === 'oneOf' || /oneOf/.test(i.message ?? '')));

/** A `validateSchema({ schema })` that combines both. */
export function hybridValidator(sdkValidate, davidValidate) {
  return ({ schema }) => {
    const sdk = sdkValidate({ schema });
    if (sdk.valid || !davidValidate || !onlyOneOf(sdk.schemaIssues ?? [])) return sdk;
    return davidValidate({ schema });
  };
}
