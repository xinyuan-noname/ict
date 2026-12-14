package filestore

import (
	"context"

	"ict/server/internal/domain"
)

// CreateLocalCredential 在进程内互斥锁下原子地写入一条本地账号凭据。
// 用户名（归一化后）已存在时返回 created=false、err=nil；写盘失败时回滚内存状态。
func (s *Store) CreateLocalCredential(_ context.Context, cred domain.LocalCredential) (bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, ok := s.data.LocalCredentials[cred.Username]; ok {
		return false, nil
	}
	s.data.LocalCredentials[cred.Username] = cred
	if err := s.flushLocked(); err != nil {
		delete(s.data.LocalCredentials, cred.Username)
		return false, err
	}
	return true, nil
}

// FindLocalCredential 按归一化用户名点查本地账号凭据。
func (s *Store) FindLocalCredential(_ context.Context, username string) (domain.LocalCredential, bool, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	cred, ok := s.data.LocalCredentials[username]
	return cred, ok, nil
}
