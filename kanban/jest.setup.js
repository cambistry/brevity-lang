// The board's tests wait on real processes, files and git, each wait bounded by the test
// itself: on a loaded machine, that bound says what failed, not jest's 5 s.
import { jest } from '@jest/globals';

jest.setTimeout(30000);
