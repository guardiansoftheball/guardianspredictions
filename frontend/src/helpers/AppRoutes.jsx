import React from 'react';
import { Route, Switch, Redirect } from 'react-router-dom';
import { useAuth } from './AuthContent';
import ChangePassword from '../pages/changepassword/ChangePassword';
import Profile from '../pages/profile/Profile';
import Markets from '../pages/markets/Markets';
import Create from '../pages/create/Create';
import About from '../pages/about/About';
import Stats from '../pages/stats/Stats';
import NewStats from '../pages/stats/NewStats';
import Home from '../pages/home/Home';
import MarketDetails from '../pages/marketDetails/MarketDetails';
import MarketGroupDetails from '../pages/marketGroupDetails/MarketGroupDetails';
import User from '../pages/user/User';
import Style from '../pages/style/Style';
import AdminDashboard from '../pages/admin/AdminDashboard';
import CommentModerationPage from '../pages/moderation/CommentModerationPage';
import LegalPage from '../pages/legal/LegalPage';
import NotFound from '../pages/notfound/NotFound';
import Faq from '../pages/faq/Faq';
import DesignPreview from '../pages/designpreview/DesignPreview';
import NewHome from '../pages/newhome/NewHome';
import NewMarkets from '../pages/newmarkets/NewMarkets';
import TestMarketDetails from '../pages/testmarketdetails/TestMarketDetails';
import TestAdminMarketsReview from '../pages/testadminmarketsreview/TestAdminMarketsReview';
import AdminUsersPage from '../pages/adminusers/AdminUsersPage';
import TestAdminCreate from '../pages/testadmincreate/TestAdminCreate';
import NewProfile from '../pages/newprofile/NewProfile';
import useFrontendConfig from '../hooks/useFrontendConfig';

const AppRoutes = () => {
  const auth = useAuth();

  const isLoggedIn = !!auth.username;
  const isRegularUser = isLoggedIn && auth.usertype !== 'ADMIN';
  const { frontendConfig } = useFrontendConfig();
  const isModeratorMode = frontendConfig?.game?.mode === 'moderator';
  const isActiveModerator = auth.usertype === 'MODERATOR' && auth.moderatorStatus === 'active';
  const isSuspendedModerator = auth.usertype === 'MODERATOR' && auth.moderatorStatus === 'suspended';
  const canCreateMarket = isRegularUser && !isSuspendedModerator && (!isModeratorMode || isActiveModerator);
  const mustChangePassword = isLoggedIn && auth.changePasswordNeeded;
  const renderAdminDashboard = (props = {}) => (
    isLoggedIn && mustChangePassword ? (
      <Redirect to='/changepassword' />
    ) : isLoggedIn && auth.usertype === 'ADMIN' ? (
      <AdminDashboard {...props} />
    ) : (
      <Redirect to='/' />
    )
  );

  const renderAdminUsers = (defaultTab) => (
    isLoggedIn && mustChangePassword ? (
      <Redirect to='/changepassword' />
    ) : isLoggedIn && auth.usertype === 'ADMIN' ? (
      <AdminUsersPage defaultTab={defaultTab} />
    ) : (
      <Redirect to='/' />
    )
  );

  return (
    <Switch>
      {/* Stylepage */}
      <Route exact path='/style' component={Style} />

      {/* Design Preview */}
      <Route exact path='/design-preview' component={DesignPreview} />

      {/* Old Home - legacy UI */}
      <Route exact path='/old'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <Home />
        )}
      </Route>

      {/* Old Markets - legacy UI */}
      <Route exact path='/old/markets'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <Markets />
        )}
      </Route>

      {/* Former address of /markets: keeps shared links and their filters working */}
      <Route exact path='/new-markets' render={({ location }) => <Redirect to={{ ...location, pathname: '/markets' }} />} />

      {/* Old Market Details - legacy UI */}
      <Route exact path='/old/markets/:marketId'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <MarketDetails />
        )}
      </Route>

      {/* Old Admin Markets Review - legacy UI */}
      <Route exact path='/old/admin/markets/review'>
        {renderAdminDashboard({ defaultTab: 'Review Markets', defaultReviewTab: 'Pending Review' })}
      </Route>

      {/* Old Create Market - legacy UI */}
      <Route exact path='/old/create'>
        {!isLoggedIn ? (
          <Redirect to='/' />
        ) : mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : canCreateMarket ? (
          <Create />
        ) : (
          <Redirect to='/' />
        )}
      </Route>

      {/* Own account (portfolio) and public user profiles */}
      <Route exact path='/portfolio/:section?'>
        {isRegularUser ? <NewProfile /> : <Redirect to='/' />}
      </Route>
      <Route exact path='/users/:username'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <NewProfile />
        )}
      </Route>
      <Redirect exact from='/newprofile' to='/portfolio' />
      <Redirect exact from='/newprofile/:username' to='/users/:username' />

      {/* Public Routes */}
      <Route exact path='/about'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <About />
        )}
      </Route>
      <Route exact path='/terms'>
        <LegalPage doc='terms' />
      </Route>
      <Route exact path='/privacy'>
        <LegalPage doc='privacy' />
      </Route>
      <Route exact path='/faq'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <Faq />
        )}
      </Route>
      <Route exact path='/markets/topic/:slug'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <Markets />
        )}
      </Route>
      <Route exact path='/markets/group/:groupId'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <MarketGroupDetails />
        )}
      </Route>
      <Route exact path='/markets/:marketId' component={TestMarketDetails} />
      <Route exact path='/markets'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <NewMarkets />
        )}
      </Route>
      <Route exact path='/polls'>
        <Redirect to='/' />
      </Route>
      <Redirect exact from='/user/:username' to='/users/:username' />
      <Route exact path='/stats'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <NewStats />
        )}
      </Route>
      <Route exact path='/old/stats'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <Stats />
        )}
      </Route>

      {/* Private Routes for Regular Users Only */}
      <Route exact path='/changepassword'>
	{isLoggedIn ? <ChangePassword /> : <Redirect to='/' />}
      </Route>
      <Route exact path='/create'>
        {!isLoggedIn ? (
          <Redirect to='/' />
        ) : mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : canCreateMarket ? (
          <TestAdminCreate />
        ) : (
          <Redirect to='/' />
        )}
      </Route>
      <Route exact path='/notifications'>
        <Redirect to='/' />
      </Route>
      <Route exact path='/profile'>
        {isRegularUser ? <Profile /> : <Redirect to='/' />}
      </Route>

      {/* Admin Routes */}
      <Route exact path='/admin/markets/review'>
        {isLoggedIn && auth.usertype === 'ADMIN' ? (
          <TestAdminMarketsReview />
        ) : (
          <Redirect to='/' />
        )}
      </Route>
      <Route exact path='/admin/markets/stewardship'>
        {renderAdminDashboard({ defaultTab: 'Review Markets', defaultReviewTab: 'Stewardship' })}
      </Route>
      <Route exact path='/admin/markets/amendments'>
        {renderAdminDashboard({ defaultTab: 'Review Markets', defaultReviewTab: 'Description Amendments' })}
      </Route>
      <Route exact path='/admin/markets/answer-additions'>
        {renderAdminDashboard({ defaultTab: 'Review Markets', defaultReviewTab: 'Answer Additions' })}
      </Route>
      <Route exact path='/admin/markets/tags'>
        {renderAdminDashboard({ defaultTab: 'Review Markets', defaultReviewTab: 'Tags' })}
      </Route>
      <Route exact path='/admin/users'>
        {renderAdminUsers('users')}
      </Route>
      <Route exact path='/admin/users/add'>
        {renderAdminUsers('create')}
      </Route>
      <Route exact path='/moderation/comments'>
        {isLoggedIn && !mustChangePassword && (isActiveModerator || auth.usertype === 'ADMIN') ? (
          <CommentModerationPage />
        ) : (
          <Redirect to='/' />
        )}
      </Route>
      <Route exact path='/admin/comments'>
        {renderAdminDashboard({ defaultTab: 'Comments' })}
      </Route>
      <Route exact path='/admin/cms'>
        {renderAdminDashboard({ defaultTab: 'CMS' })}
      </Route>
      <Route exact path='/admin'>
        {renderAdminDashboard()}
      </Route>

      {/* Home Route */}
      <Route exact path='/'>
        {isLoggedIn && mustChangePassword ? (
          <Redirect to='/changepassword' />
        ) : (
          <NewHome />
        )}
      </Route>

      {/* 404 Route - This should be the last route */}
      <Route path='*'>
        <NotFound />
      </Route>
    </Switch>
  );
};

export default AppRoutes;
