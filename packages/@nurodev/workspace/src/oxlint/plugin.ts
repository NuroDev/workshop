import { definePlugin } from 'vite-plus/lint/plugins';

import { noAsyncTransactionSync } from '#/oxlint/rules/cloudflare/no-async-transaction-sync.ts';
import { noDurableObjectInterval } from '#/oxlint/rules/cloudflare/no-durable-object-interval.ts';
import { noNestedStep } from '#/oxlint/rules/cloudflare/no-nested-step.ts';
import { noNondeterministicWorkflow } from '#/oxlint/rules/cloudflare/no-nondeterministic-workflow.ts';
import { noPlainSecretBinding } from '#/oxlint/rules/cloudflare/no-plain-secret-binding.ts';
import { noRawStorageAccess } from '#/oxlint/rules/cloudflare/no-raw-storage-access.ts';
import { noRelativeAlarmTime } from '#/oxlint/rules/cloudflare/no-relative-alarm-time.ts';
import { noStepClosureMutation } from '#/oxlint/rules/cloudflare/no-step-closure-mutation.ts';
import { noUnguardedConstructorAlarm } from '#/oxlint/rules/cloudflare/no-unguarded-constructor-alarm.ts';
import { noUnsupportedSql } from '#/oxlint/rules/cloudflare/no-unsupported-sql.ts';
import { preferHibernatableWebsocket } from '#/oxlint/rules/cloudflare/prefer-hibernatable-websocket.ts';
import { preferServiceRpc } from '#/oxlint/rules/cloudflare/prefer-service-rpc.ts';
import { requireAlarmHandler } from '#/oxlint/rules/cloudflare/require-alarm-handler.ts';
import { requireAlarmRearm } from '#/oxlint/rules/cloudflare/require-alarm-rearm.ts';
import { requireCloudflareConfig } from '#/oxlint/rules/cloudflare/require-cloudflare-config.ts';
import { requireCompatibilityDate } from '#/oxlint/rules/cloudflare/require-compatibility-date.ts';
import { requirePreviewIsolation } from '#/oxlint/rules/cloudflare/require-preview-isolation.ts';
import { requireSecretExample } from '#/oxlint/rules/cloudflare/require-secret-example.ts';
import { requireWorkerWiring } from '#/oxlint/rules/cloudflare/require-worker-wiring.ts';
import { noEmDash } from '#/oxlint/rules/no-em-dash.ts';
import { noInterfacePrefix } from '#/oxlint/rules/no-interface-prefix.ts';
import { noInternalOverride } from '#/oxlint/rules/no-internal-override.ts';
import { noInterpolatedSql } from '#/oxlint/rules/no-interpolated-sql.ts';
import { noInvalidExample } from '#/oxlint/rules/no-invalid-example.ts';
import { noObjectSpread } from '#/oxlint/rules/no-object-spread.ts';
import { noWorkspaceToolConfig } from '#/oxlint/rules/no-workspace-tool-config.ts';
import { noMismatchedRuleMessages } from '#/oxlint/rules/oxlint/no-mismatched-rule-messages.ts';
import { requireDisableReason } from '#/oxlint/rules/oxlint/require-disable-reason.ts';
import { requireRegisteredRule } from '#/oxlint/rules/oxlint/require-registered-rule.ts';
import { requireRuleOffReason } from '#/oxlint/rules/oxlint/require-rule-off-reason.ts';
import { preferArrowProperty } from '#/oxlint/rules/prefer-arrow-property.ts';
import { preferChainedHonoRoutes } from '#/oxlint/rules/prefer-chained-hono-routes.ts';
import { preferEarlyReturn } from '#/oxlint/rules/prefer-early-return.ts';
import { preferImportAlias } from '#/oxlint/rules/prefer-import-alias.ts';
import { preferSatisfies } from '#/oxlint/rules/prefer-satisfies.ts';
import { preferSharedCoverage } from '#/oxlint/rules/prefer-shared-coverage.ts';
import { requireBundledVersion } from '#/oxlint/rules/require-bundled-version.ts';
import { requireCatalogVersion } from '#/oxlint/rules/require-catalog-version.ts';
import { requireConstantCase } from '#/oxlint/rules/require-constant-case.ts';
import { requireJsdoc } from '#/oxlint/rules/require-jsdoc.ts';
import { requireKebabCaseRoute } from '#/oxlint/rules/require-kebab-case-route.ts';
import { requireMatchingExports } from '#/oxlint/rules/require-matching-exports.ts';
import { requirePublishedFiles } from '#/oxlint/rules/require-published-files.ts';
import { requireReleaseFiles } from '#/oxlint/rules/require-release-files.ts';
import { requireSnakeCaseTable } from '#/oxlint/rules/require-snake-case-table.ts';
import { requireTestProjects } from '#/oxlint/rules/require-test-projects.ts';
import { requireTodoOwner } from '#/oxlint/rules/require-todo-owner.ts';
import { requireWorkspaceTasks } from '#/oxlint/rules/require-workspace-tasks.ts';
import { noResultUnwrap } from '#/oxlint/rules/result/no-result-unwrap.ts';
import { noThrow } from '#/oxlint/rules/result/no-throw.ts';
import { noTryCatch } from '#/oxlint/rules/result/no-try-catch.ts';
import { noUnwrappedAwait } from '#/oxlint/rules/result/no-unwrapped-await.ts';
import { noUnwrappedFetch } from '#/oxlint/rules/result/no-unwrapped-fetch.ts';
import { requireResultMethod } from '#/oxlint/rules/result/require-result-method.ts';
import { noHandwrittenSchemaType } from '#/oxlint/rules/schema/no-handwritten-schema-type.ts';
import { noThrowingParse } from '#/oxlint/rules/schema/no-throwing-parse.ts';
import { noZodInClient } from '#/oxlint/rules/schema/no-zod-in-client.ts';
import { preferInferredSchemaType } from '#/oxlint/rules/schema/prefer-inferred-schema-type.ts';
import { requireSchemaSuffix } from '#/oxlint/rules/schema/require-schema-suffix.ts';
import { requireSchemasFolder } from '#/oxlint/rules/schema/require-schemas-folder.ts';
import { preferNamedTestCases } from '#/oxlint/rules/test/prefer-named-test-cases.ts';
import { preferTestClient } from '#/oxlint/rules/test/prefer-test-client.ts';
import { preferTestContextExpect } from '#/oxlint/rules/test/prefer-test-context-expect.ts';
import { requireTestsFolder } from '#/oxlint/rules/test/require-tests-folder.ts';
import { verbFirstFunctionName } from '#/oxlint/rules/verb-first-function-name.ts';

export default definePlugin({
	meta: {
		name: 'nurodev',
	},
	rules: {
		'cloudflare/no-async-transaction-sync': noAsyncTransactionSync,
		'cloudflare/no-durable-object-interval': noDurableObjectInterval,
		'cloudflare/no-nested-step': noNestedStep,
		'cloudflare/no-nondeterministic-workflow': noNondeterministicWorkflow,
		'cloudflare/no-plain-secret-binding': noPlainSecretBinding,
		'cloudflare/no-raw-storage-access': noRawStorageAccess,
		'cloudflare/no-relative-alarm-time': noRelativeAlarmTime,
		'cloudflare/no-step-closure-mutation': noStepClosureMutation,
		'cloudflare/no-unguarded-constructor-alarm': noUnguardedConstructorAlarm,
		'cloudflare/no-unsupported-sql': noUnsupportedSql,
		'cloudflare/prefer-hibernatable-websocket': preferHibernatableWebsocket,
		'cloudflare/prefer-service-rpc': preferServiceRpc,
		'cloudflare/require-alarm-handler': requireAlarmHandler,
		'cloudflare/require-alarm-rearm': requireAlarmRearm,
		'cloudflare/require-cloudflare-config': requireCloudflareConfig,
		'cloudflare/require-compatibility-date': requireCompatibilityDate,
		'cloudflare/require-preview-isolation': requirePreviewIsolation,
		'cloudflare/require-secret-example': requireSecretExample,
		'cloudflare/require-worker-wiring': requireWorkerWiring,
		'no-em-dash': noEmDash,
		'no-interface-prefix': noInterfacePrefix,
		'no-internal-override': noInternalOverride,
		'no-interpolated-sql': noInterpolatedSql,
		'no-invalid-example': noInvalidExample,
		'no-object-spread': noObjectSpread,
		'no-workspace-tool-config': noWorkspaceToolConfig,
		'oxlint/no-mismatched-rule-messages': noMismatchedRuleMessages,
		'oxlint/require-disable-reason': requireDisableReason,
		'oxlint/require-registered-rule': requireRegisteredRule,
		'oxlint/require-rule-off-reason': requireRuleOffReason,
		'prefer-arrow-property': preferArrowProperty,
		'prefer-chained-hono-routes': preferChainedHonoRoutes,
		'prefer-early-return': preferEarlyReturn,
		'prefer-import-alias': preferImportAlias,
		'prefer-satisfies': preferSatisfies,
		'prefer-shared-coverage': preferSharedCoverage,
		'require-bundled-version': requireBundledVersion,
		'require-catalog-version': requireCatalogVersion,
		'require-constant-case': requireConstantCase,
		'require-jsdoc': requireJsdoc,
		'require-kebab-case-route': requireKebabCaseRoute,
		'require-matching-exports': requireMatchingExports,
		'require-published-files': requirePublishedFiles,
		'require-release-files': requireReleaseFiles,
		'require-snake-case-table': requireSnakeCaseTable,
		'require-test-projects': requireTestProjects,
		'require-todo-owner': requireTodoOwner,
		'require-workspace-tasks': requireWorkspaceTasks,
		'result/no-result-unwrap': noResultUnwrap,
		'result/no-throw': noThrow,
		'result/no-try-catch': noTryCatch,
		'result/no-unwrapped-await': noUnwrappedAwait,
		'result/no-unwrapped-fetch': noUnwrappedFetch,
		'result/require-result-method': requireResultMethod,
		'schema/no-handwritten-schema-type': noHandwrittenSchemaType,
		'schema/no-throwing-parse': noThrowingParse,
		'schema/no-zod-in-client': noZodInClient,
		'schema/prefer-inferred-schema-type': preferInferredSchemaType,
		'schema/require-schema-suffix': requireSchemaSuffix,
		'schema/require-schemas-folder': requireSchemasFolder,
		'test/prefer-named-test-cases': preferNamedTestCases,
		'test/prefer-test-client': preferTestClient,
		'test/prefer-test-context-expect': preferTestContextExpect,
		'test/require-tests-folder': requireTestsFolder,
		'verb-first-function-name': verbFirstFunctionName,
	},
});
