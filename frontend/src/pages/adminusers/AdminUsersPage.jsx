import React, { useEffect, useState } from 'react';
import { Link, useHistory } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Navbar from '../../components/navbar/Navbar';
import Footer from '../../components/footer/Footer';
import LoadingSpinner from '../../components/loaders/LoadingSpinner';
import { TopGlow } from '../../components/ui/BlueGlow';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import {
  Button,
  EmptyText,
  ErrorText,
  FIELD_CLASS,
  Hint,
  PaginationBar,
  RowList,
  SearchInput,
  SuccessText,
  Tabs,
  formatReviewDate,
} from '../../components/layouts/admin/reviewUi';
import {
  createAdminUser,
  listAdminUsers,
  promoteUserToModerator,
  updateModeratorSuspension,
} from '../../api/adminUsersApi';
import { DOMAIN_URL } from '../../config';
import { useAuth } from '../../helpers/AuthContent';

const PAGE_SIZE = 20;

const SuspendForm = ({ busy, onSubmit, onCancel }) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(reason.trim()); }} className="grid gap-3">
      <textarea
        aria-label={t('adminUsers.suspendReason')}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={3}
        autoFocus
        placeholder={t('adminUsers.suspendReason')}
        className={`${FIELD_CLASS} resize-y`}
      />
      <div className="flex gap-2">
        <Button type="submit" variant="danger" className="flex-1" disabled={busy || !reason.trim()}>{t('adminUsers.suspend')}</Button>
        <Button className="flex-1" disabled={busy} onClick={onCancel}>{t('adminReview.common.cancel')}</Button>
      </div>
    </form>
  );
};

const UserList = ({ usertype }) => {
  const { t, i18n } = useTranslation();
  const { token } = useAuth();
  const [confirm, confirmDialog] = useConfirm();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyUser, setBusyUser] = useState('');
  const [suspendingUser, setSuspendingUser] = useState('');

  useEffect(() => {
    if (!token) return undefined;
    let ignore = false;
    const timeoutId = window.setTimeout(async () => {
      setLoading(true);
      try {
        const result = await listAdminUsers({ token, usertype, query, limit: PAGE_SIZE, offset: page * PAGE_SIZE });
        if (ignore) return;
        const rows = result.users || [];
        // The last user of a page may have just moved to the other tab.
        if (!rows.length && page > 0) { setPage(page - 1); return; }
        setUsers(rows);
        setTotal(Number(result.total || 0));
      } catch (err) {
        if (!ignore) { setError(err.message || t('adminUsers.loadError')); setUsers([]); setTotal(0); }
      } finally {
        if (!ignore) setLoading(false);
      }
    }, query ? 300 : 0);
    return () => { ignore = true; window.clearTimeout(timeoutId); };
  }, [token, usertype, query, page, reloadKey, t]);

  const run = async (user, action, doneKey) => {
    setError('');
    setSuccess('');
    setBusyUser(user.username);
    try {
      await action();
      setSuspendingUser('');
      setSuccess(t(doneKey, { user: user.username }));
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err.message || t('adminUsers.actionError'));
    } finally {
      setBusyUser('');
    }
  };

  const promote = async (user) => {
    const accepted = await confirm({
      title: t('adminUsers.promoteTitle', { user: user.username }),
      body: t('adminUsers.promoteBody'),
      confirmLabel: t('adminUsers.promote'),
    });
    if (accepted) run(user, () => promoteUserToModerator({ token, username: user.username }), 'adminUsers.promoted');
  };

  const renderActions = (user) => {
    const busy = busyUser === user.username;
    if (user.usertype !== 'MODERATOR') {
      return <Button className="w-full" disabled={busy} onClick={() => promote(user)}>{t('adminUsers.promote')}</Button>;
    }
    if (user.moderatorStatus === 'suspended') {
      return (
        <Button className="w-full" disabled={busy} onClick={() => run(user, () => updateModeratorSuspension({ token, username: user.username, suspended: false, reason: '' }), 'adminUsers.unsuspended')}>
          {t('adminUsers.unsuspend')}
        </Button>
      );
    }
    if (suspendingUser === user.username) {
      return (
        <SuspendForm
          busy={busy}
          onCancel={() => setSuspendingUser('')}
          onSubmit={(reason) => run(user, () => updateModeratorSuspension({ token, username: user.username, suspended: true, reason }), 'adminUsers.suspended')}
        />
      );
    }
    return <Button variant="danger" className="w-full" onClick={() => setSuspendingUser(user.username)}>{t('adminUsers.suspend')}</Button>;
  };

  if (loading && !users.length && !query) return <LoadingSpinner />;

  return (
    <div className="grid gap-6">
      {confirmDialog}
      <SearchInput id={`users-search-${usertype}`} label={t('adminUsers.search')} value={query} onChange={(value) => { setQuery(value); setPage(0); }} placeholder={t('adminUsers.searchPlaceholder')} />
      <ErrorText msg={error} />
      <SuccessText msg={success} />
      {!users.length ? <EmptyText>{t('adminUsers.empty')}</EmptyText> : (
        <RowList>
          {users.map((user) => {
            const suspended = user.moderatorStatus === 'suspended';
            return (
              <li key={user.username} className="grid gap-4 py-5 sm:grid-cols-[minmax(0,1fr)_240px] sm:gap-8">
                <div className="min-w-0">
                  <h2 className="break-words text-xl font-semibold leading-7 text-white">
                    <Link to={`/users/${user.username}`} className="hover:underline">{user.displayName || user.username}</Link>
                  </h2>
                  <p className="mt-1 text-[15px] leading-6 text-white/60">
                    @{user.username}
                    {user.createdAt && <> · {t('adminUsers.since', { date: formatReviewDate(user.createdAt, i18n.language) })}</>}
                  </p>
                  {suspended && (
                    <p className="mt-2 break-words text-[15px] leading-6 text-white/75">
                      <span className="text-[#fb8b96]">{t('adminUsers.suspendedSince', { date: formatReviewDate(user.moderatorSuspendedAt, i18n.language) })}</span>
                      {user.moderatorSuspensionReason && <> · {user.moderatorSuspensionReason}</>}
                    </p>
                  )}
                </div>
                <div>{renderActions(user)}</div>
              </li>
            );
          })}
        </RowList>
      )}
      <PaginationBar page={page} pageSize={PAGE_SIZE} visibleCount={users.length} total={total} onPage={setPage} loading={loading} />
    </div>
  );
};

const CreateUser = () => {
  const { t } = useTranslation();
  const { token } = useAuth();
  const [username, setUsername] = useState('');
  const [created, setCreated] = useState(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const result = await createAdminUser({ token, username });
      setCreated({ username: result.username || username, password: result.password });
    } catch (err) {
      setError(err.message || t('adminUsers.actionError'));
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${DOMAIN_URL}\n${t('adminUsers.username')}: ${created.username}\n${t('adminUsers.password')}: ${created.password}`);
      setCopied(true);
    } catch {
      setError(t('adminUsers.copyError'));
    }
  };

  const reset = () => { setCreated(null); setUsername(''); setCopied(false); setError(''); };

  if (created) {
    return (
      <div className="grid max-w-xl gap-5">
        <Hint>{t('adminUsers.createdHint')}</Hint>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-base">
          <dt className="text-white/60">{t('adminUsers.username')}</dt>
          <dd className="break-all text-white">{created.username}</dd>
          <dt className="text-white/60">{t('adminUsers.password')}</dt>
          <dd className="break-all text-white">{created.password}</dd>
        </dl>
        <ErrorText msg={error} />
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={copy}>{t(copied ? 'adminUsers.copied' : 'adminUsers.copy')}</Button>
          <Button onClick={reset}>{t('adminUsers.createAnother')}</Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid max-w-xl gap-4">
      <label className="grid gap-2 text-[15px] text-white/75">
        {t('adminUsers.username')}
        <input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={30} pattern="[a-z0-9]+" title={t('adminUsers.usernameHint')} autoComplete="off" autoCapitalize="none" className={`${FIELD_CLASS} h-12`} />
      </label>
      <Hint>{t('adminUsers.usernameHint')}</Hint>
      <ErrorText msg={error} />
      <Button type="submit" variant="primary" className="justify-self-start" disabled={saving}>{t('adminUsers.create')}</Button>
    </form>
  );
};

const TAB_PATHS = { create: '/admin/users/add' };

/** Users, moderators and account creation, for admins. */
export default function AdminUsersPage({ defaultTab = 'users' }) {
  const { t } = useTranslation();
  const history = useHistory();
  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => { setActiveTab(defaultTab); }, [defaultTab]);
  useEffect(() => { document.title = t('adminUsers.pageTitle'); }, [t]);

  const changeTab = (key) => {
    setActiveTab(key);
    history.replace(TAB_PATHS[key] || '/admin/users');
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#050811]">
      <div className="relative">
        <TopGlow />
        <Navbar />
        <main className="relative z-10 mx-auto min-h-screen max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
          <h1 className="mb-6 text-3xl font-bold text-white">{t('adminUsers.heading')}</h1>
          <Tabs
            tabs={['users', 'moderators', 'create'].map((key) => ({ key, label: t(`adminUsers.tabs.${key}`) }))}
            active={activeTab}
            onChange={changeTab}
          />
          <div className="pt-6">
            {activeTab === 'users' && <UserList key="users" usertype="REGULAR" />}
            {activeTab === 'moderators' && <UserList key="moderators" usertype="MODERATOR" />}
            {activeTab === 'create' && <CreateUser />}
          </div>
        </main>
      </div>
      <Footer />
    </div>
  );
}
