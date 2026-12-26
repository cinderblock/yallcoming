import { manifestResponse } from '~/manifest';

/** Browsers fetch manifests without cookies, so this one is open to all. It holds nothing private. */
export const loader = () => manifestResponse('/host');
