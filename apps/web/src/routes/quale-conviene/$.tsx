import { createFileRoute } from '@tanstack/react-router';

import { toQualeConviene } from './-redirect.ts';

export const Route = createFileRoute('/quale-conviene/$')({ beforeLoad: toQualeConviene });
