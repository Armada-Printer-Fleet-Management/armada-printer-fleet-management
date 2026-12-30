import { createIcon } from './create-icon';

/** A hollow ring: the queue does not accept prints. */
export const NotAcceptingIcon = createIcon(
  'NotAcceptingIcon',
  <circle cx="12" cy="12" r="5" strokeWidth={4} />,
);
