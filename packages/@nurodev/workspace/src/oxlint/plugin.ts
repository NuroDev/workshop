import { definePlugin } from 'vite-plus/lint/plugins';

import { avoidReturningUndefined } from '#/oxlint/rules/avoid-returning-undefined.ts';
import { noAwaitBetweenWrites } from '#/oxlint/rules/cloudflare/durable-objects/no-await-between-writes.ts';
import { noBlockConcurrencyOutsideConstructor } from '#/oxlint/rules/cloudflare/durable-objects/no-block-concurrency-outside-constructor.ts';
import { noGlobalSingleton } from '#/oxlint/rules/cloudflare/durable-objects/no-global-singleton.ts';
import { noInterval } from '#/oxlint/rules/cloudflare/durable-objects/no-interval.ts';
import { noIoBetweenReadAndWrite } from '#/oxlint/rules/cloudflare/durable-objects/no-io-between-read-and-write.ts';
import { noIoInBlockConcurrency } from '#/oxlint/rules/cloudflare/durable-objects/no-io-in-block-concurrency.ts';
import { noPragmaUserVersion } from '#/oxlint/rules/cloudflare/durable-objects/no-pragma-user-version.ts';
import { noSchemaOutsideConstructor } from '#/oxlint/rules/cloudflare/durable-objects/no-schema-outside-constructor.ts';
import { noUnguardedConstructorAlarm } from '#/oxlint/rules/cloudflare/durable-objects/no-unguarded-constructor-alarm.ts';
import { noWebsocketClassState } from '#/oxlint/rules/cloudflare/durable-objects/no-websocket-class-state.ts';
import { preferGetByName } from '#/oxlint/rules/cloudflare/durable-objects/prefer-get-by-name.ts';
import { preferHibernatableWebsocket } from '#/oxlint/rules/cloudflare/durable-objects/prefer-hibernatable-websocket.ts';
import { preferRpc } from '#/oxlint/rules/cloudflare/durable-objects/prefer-rpc.ts';
import { requireAlarmHandler } from '#/oxlint/rules/cloudflare/durable-objects/require-alarm-handler.ts';
import { noDirectDatabaseUrl } from '#/oxlint/rules/cloudflare/no-direct-database-url.ts';
import { noPlainSecretBinding } from '#/oxlint/rules/cloudflare/no-plain-secret-binding.ts';
import { preferBinding } from '#/oxlint/rules/cloudflare/prefer-binding.ts';
import { requireEnvExample } from '#/oxlint/rules/cloudflare/require-env-example.ts';
import { requireObservability } from '#/oxlint/rules/cloudflare/require-observability.ts';
import { requirePreviewIsolation } from '#/oxlint/rules/cloudflare/require-preview-isolation.ts';
import { requireReadmeSecrets } from '#/oxlint/rules/cloudflare/require-readme-secrets.ts';
import { requireSharedCompatibilityDate } from '#/oxlint/rules/cloudflare/require-shared-compatibility-date.ts';
import { requireSqliteStorage } from '#/oxlint/rules/cloudflare/require-sqlite-storage.ts';
import { requireTestSecrets } from '#/oxlint/rules/cloudflare/require-test-secrets.ts';
import { requireWorkerName } from '#/oxlint/rules/cloudflare/require-worker-name.ts';
import { noLongStepTimeout } from '#/oxlint/rules/cloudflare/workflows/no-long-step-timeout.ts';
import { noSideEffectOutsideStep } from '#/oxlint/rules/cloudflare/workflows/no-side-effect-outside-step.ts';
import { preferDotNotationQueries } from '#/oxlint/rules/drizzle/prefer-dot-notation-queries.ts';
import { requireSnakeCaseTable } from '#/oxlint/rules/drizzle/require-snake-case-table.ts';
import { preferChainedRoutes } from '#/oxlint/rules/hono/prefer-chained-routes.ts';
import { preferTestClient } from '#/oxlint/rules/hono/prefer-test-client.ts';
import { requireKebabCaseRoute } from '#/oxlint/rules/hono/require-kebab-case-route.ts';
import { noEmDash } from '#/oxlint/rules/no-em-dash.ts';
import { noInterpolatedSql } from '#/oxlint/rules/no-interpolated-sql.ts';
import { noRandomToken } from '#/oxlint/rules/no-random-token.ts';
import { noRestrictedExportImports } from '#/oxlint/rules/no-restricted-export-imports.ts';
import { noTimingUnsafeCompare } from '#/oxlint/rules/no-timing-unsafe-compare.ts';
import { requireDisableReason } from '#/oxlint/rules/oxlint/require-disable-reason.ts';
import { requireGroupPrefix } from '#/oxlint/rules/oxlint/require-group-prefix.ts';
import { requireRuleOffReason } from '#/oxlint/rules/oxlint/require-rule-off-reason.ts';
import { preferImportAttributes } from '#/oxlint/rules/prefer-import-attributes.ts';
import { preferMultilineObjects } from '#/oxlint/rules/prefer-multiline-objects.ts';
import { requireConstantCase } from '#/oxlint/rules/require-constant-case.ts';
import { requireDedentLanguage } from '#/oxlint/rules/require-dedent-language.ts';
import { requireExportJsdoc } from '#/oxlint/rules/require-export-jsdoc.ts';
import { requireFileSuffix } from '#/oxlint/rules/require-file-suffix.ts';
import { requireTodoOwner } from '#/oxlint/rules/require-todo-owner.ts';
import { noPromiseCatch } from '#/oxlint/rules/result/no-promise-catch.ts';
import { noThrow } from '#/oxlint/rules/result/no-throw.ts';
import { noTryCatch } from '#/oxlint/rules/result/no-try-catch.ts';
import { noUnsafeFetch } from '#/oxlint/rules/result/no-unsafe-fetch.ts';
import { noUnsafeJsonParse } from '#/oxlint/rules/result/no-unsafe-json-parse.ts';
import { noUnwrap } from '#/oxlint/rules/result/no-unwrap.ts';
import { preferMatch } from '#/oxlint/rules/result/prefer-match.ts';
import { preferTaggedErrors } from '#/oxlint/rules/result/prefer-tagged-errors.ts';
import { noThrowingParse } from '#/oxlint/rules/schema/no-throwing-parse.ts';
import { preferInferredSchemaType } from '#/oxlint/rules/schema/prefer-inferred-schema-type.ts';
import { requireSchemaSuffix } from '#/oxlint/rules/schema/require-schema-suffix.ts';
import { requireSchemasFolder } from '#/oxlint/rules/schema/require-schemas-folder.ts';
import { noAwaitInExpect } from '#/oxlint/rules/test/no-await-in-expect.ts';
import { preferNamedTestCases } from '#/oxlint/rules/test/prefer-named-test-cases.ts';
import { requireBindingTypes } from '#/oxlint/rules/test/require-binding-types.ts';
import { requireExpectMatcher } from '#/oxlint/rules/test/require-expect-matcher.ts';
import { requireExportedTestClass } from '#/oxlint/rules/test/require-exported-test-class.ts';
import { requireSharedConfig } from '#/oxlint/rules/test/require-shared-config.ts';
import { requireThrowMessage } from '#/oxlint/rules/test/require-throw-message.ts';
import { noInterfacePrefix } from '#/oxlint/rules/typescript/no-interface-prefix.ts';
import { preferJsonTypeArgument } from '#/oxlint/rules/typescript/prefer-json-type-argument.ts';
import { noWorkspaceToolConfig } from '#/oxlint/rules/vite-plus/no-workspace-tool-config.ts';
import { requireBuildBeforeTest } from '#/oxlint/rules/vite-plus/require-build-before-test.ts';
import { requireWorkspaceTasks } from '#/oxlint/rules/vite-plus/require-workspace-tasks.ts';

export default definePlugin({
	meta: {
		name: 'nurodev',
	},
	rules: {
		'avoid-returning-undefined': avoidReturningUndefined,
		'cloudflare/durable-objects/no-await-between-writes': noAwaitBetweenWrites,
		'cloudflare/durable-objects/no-block-concurrency-outside-constructor':
			noBlockConcurrencyOutsideConstructor,
		'cloudflare/durable-objects/no-global-singleton': noGlobalSingleton,
		'cloudflare/durable-objects/no-interval': noInterval,
		'cloudflare/durable-objects/no-io-between-read-and-write':
			noIoBetweenReadAndWrite,
		'cloudflare/durable-objects/no-io-in-block-concurrency': noIoInBlockConcurrency,
		'cloudflare/durable-objects/no-pragma-user-version': noPragmaUserVersion,
		'cloudflare/durable-objects/no-schema-outside-constructor':
			noSchemaOutsideConstructor,
		'cloudflare/durable-objects/no-unguarded-constructor-alarm':
			noUnguardedConstructorAlarm,
		'cloudflare/durable-objects/no-websocket-class-state': noWebsocketClassState,
		'cloudflare/durable-objects/prefer-get-by-name': preferGetByName,
		'cloudflare/durable-objects/prefer-hibernatable-websocket':
			preferHibernatableWebsocket,
		'cloudflare/durable-objects/prefer-rpc': preferRpc,
		'cloudflare/durable-objects/require-alarm-handler': requireAlarmHandler,
		'cloudflare/no-direct-database-url': noDirectDatabaseUrl,
		'cloudflare/no-plain-secret-binding': noPlainSecretBinding,
		'cloudflare/prefer-binding': preferBinding,
		'cloudflare/require-env-example': requireEnvExample,
		'cloudflare/require-observability': requireObservability,
		'cloudflare/require-preview-isolation': requirePreviewIsolation,
		'cloudflare/require-readme-secrets': requireReadmeSecrets,
		'cloudflare/require-shared-compatibility-date': requireSharedCompatibilityDate,
		'cloudflare/require-sqlite-storage': requireSqliteStorage,
		'cloudflare/require-test-secrets': requireTestSecrets,
		'cloudflare/require-worker-name': requireWorkerName,
		'cloudflare/workflows/no-long-step-timeout': noLongStepTimeout,
		'cloudflare/workflows/no-side-effect-outside-step': noSideEffectOutsideStep,
		'drizzle/prefer-dot-notation-queries': preferDotNotationQueries,
		'drizzle/require-snake-case-table': requireSnakeCaseTable,
		'hono/prefer-chained-routes': preferChainedRoutes,
		'hono/prefer-test-client': preferTestClient,
		'hono/require-kebab-case-route': requireKebabCaseRoute,
		'no-em-dash': noEmDash,
		'no-interpolated-sql': noInterpolatedSql,
		'no-random-token': noRandomToken,
		'no-restricted-export-imports': noRestrictedExportImports,
		'no-timing-unsafe-compare': noTimingUnsafeCompare,
		'oxlint/require-disable-reason': requireDisableReason,
		'oxlint/require-group-prefix': requireGroupPrefix,
		'oxlint/require-rule-off-reason': requireRuleOffReason,
		'prefer-import-attributes': preferImportAttributes,
		'prefer-multiline-objects': preferMultilineObjects,
		'require-constant-case': requireConstantCase,
		'require-dedent-language': requireDedentLanguage,
		'require-export-jsdoc': requireExportJsdoc,
		'require-file-suffix': requireFileSuffix,
		'require-todo-owner': requireTodoOwner,
		'result/no-promise-catch': noPromiseCatch,
		'result/no-throw': noThrow,
		'result/no-try-catch': noTryCatch,
		'result/no-unsafe-fetch': noUnsafeFetch,
		'result/no-unsafe-json-parse': noUnsafeJsonParse,
		'result/no-unwrap': noUnwrap,
		'result/prefer-match': preferMatch,
		'result/prefer-tagged-errors': preferTaggedErrors,
		'schema/no-throwing-parse': noThrowingParse,
		'schema/prefer-inferred-schema-type': preferInferredSchemaType,
		'schema/require-schema-suffix': requireSchemaSuffix,
		'schema/require-schemas-folder': requireSchemasFolder,
		'test/no-await-in-expect': noAwaitInExpect,
		'test/prefer-named-test-cases': preferNamedTestCases,
		'test/require-binding-types': requireBindingTypes,
		'test/require-expect-matcher': requireExpectMatcher,
		'test/require-exported-test-class': requireExportedTestClass,
		'test/require-shared-config': requireSharedConfig,
		'test/require-throw-message': requireThrowMessage,
		'typescript/no-interface-prefix': noInterfacePrefix,
		'typescript/prefer-json-type-argument': preferJsonTypeArgument,
		'vite-plus/no-workspace-tool-config': noWorkspaceToolConfig,
		'vite-plus/require-build-before-test': requireBuildBeforeTest,
		'vite-plus/require-workspace-tasks': requireWorkspaceTasks,
	},
});
