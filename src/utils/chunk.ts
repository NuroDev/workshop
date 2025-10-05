/**
 * Chunkify
 *
 * @description Splits up an array into chnks of arrays of a specified size
 *
 * @param {Array} array - The input array that will be chunkified
 * @param {number} [chunkSize] - The size of each chunk (**Default**: 10)
 *
 * @returns {Array<Array>} An array of chunkified arrays
 */
export function chunkify<T>(array: Array<T>, chunkSize: number = 10): Array<Array<T>> {
	const results = new Array<Array<T>>();

	while (array.length) {
		results.push(array.splice(0, chunkSize));
	}

	return results;
}
