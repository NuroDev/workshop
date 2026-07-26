/**
 * Binding contract for the entry worker, kept **out of the worker module**.
 *
 * workerd treats every named runtime export of a worker module as an
 * additional entrypoint and rejects anything that is not a handler
 * ("the provided value is not of type 'function or ExportedHandler'"), so a
 * plain constant cannot live next to the default export in `src/index.ts`.
 */

/**
 * Name of the service binding through which the entry worker reaches the
 * user's worker. Shared by the worker (which reads `env.USER`) and whatever
 * composes the workerd config.
 */
export const USER_SERVICE_BINDING = 'USER';
