import { normalizeServerUrl } from '../src/shared/serverConfig';

describe('自选服务器地址校验', () => {
  it('接受 tunnel-deploy 的 https 地址', () => {
    expect(normalizeServerUrl('https://demo.trycloudflare.com/')).toEqual({
      ok: true,
      url: 'https://demo.trycloudflare.com'
    });
    expect(normalizeServerUrl('  https://api.example.com/check  ').ok).toBe(true);
  });

  it('接受本机 / 局域网 http 开发地址，拒绝公网 http', () => {
    expect(normalizeServerUrl('http://127.0.0.1:8443').ok).toBe(true);
    expect(normalizeServerUrl('http://192.168.1.8:8443').ok).toBe(true);
    expect(normalizeServerUrl('http://example.com').ok).toBe(false);
  });

  it('拒绝空、无协议、查询参数和非法主机', () => {
    expect(normalizeServerUrl('').ok).toBe(false);
    expect(normalizeServerUrl('demo.example.com').ok).toBe(false);
    expect(normalizeServerUrl('https://example.com?x=1').ok).toBe(false);
    expect(normalizeServerUrl('https://bad host/test').ok).toBe(false);
    expect(normalizeServerUrl('ftp://example.com').ok).toBe(false);
  });
});
