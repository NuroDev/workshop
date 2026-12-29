import { getLogger } from '@logtape/logtape';

export const logger = {
	digest: getLogger(['synology-registry', 'digest']),
	router: getLogger(['synology-registry', 'router']),
};
