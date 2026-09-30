import { resolveEmulatorHost } from '../emulatorHost';

test.each([
  ['android', 'auto', '192.168.3.206:8081', '192.168.3.206'],
  ['android', '127.0.0.1', '192.168.3.206:8081', '192.168.3.206'],
  ['ios', 'localhost', 'exp://192.168.1.20:8081', '192.168.1.20'],
  ['android', undefined, '10.0.2.2:8081', '10.0.2.2'],
  ['android', 'auto', '192.168.2.50:8081', '192.168.2.50'],
  ['android', '192.168.1.40', '192.168.1.20:8081', '192.168.1.40'],
  ['web', 'auto', undefined, '127.0.0.1'],
  ['web', 'localhost', undefined, 'localhost'],
  ['android', 'auto', '127.0.0.1:8081', undefined],
  ['android', 'auto', undefined, undefined],
  ['android', 'auto', 'example.exp.direct:80', undefined],
  ['android', 'auto', 'example.ngrok-free.app:80', undefined],
  ['android', 'auto', 'user:password@example.com:8081', undefined],
  ['android', 'not a host', '192.168.1.20:8081', undefined],
])(
  'resolve host no %s com configuração %s e Metro %s',
  (platform, configuredHost, metroHost, expected) => {
    expect(resolveEmulatorHost({ platform: platform!, configuredHost, metroHost })).toBe(expected);
  },
);
