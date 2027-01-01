import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import GlobalSearch from './GlobalSearch';

export default function Header({ favoriteCount }) {
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <nav className={`hi-nav${scrolled ? ' scrolled' : ''}`}>
      <Link to="/" className="hi-brand">
        <span className="hi-brand-mark" />
        <span>HoopIndex</span>
      </Link>

      <div className="hi-nav-links">
        {[
          { to: '/',          label: 'Home'       },
          { to: '/players',   label: 'Players'    },
          { to: '/schedule',  label: 'Schedule'   },
          { to: '/bracket',   label: 'Bracket'    },
          { to: '/stats',     label: 'Stats'      },
          { to: '/teams',     label: 'Teams'      },
          { to: '/predict',   label: 'Predict'    },
          { to: '/favorites', label: 'Favourites' },
        ].map(({ to, label }) => (
          <Link key={to} to={to} className={pathname === to || (to !== '/' && pathname.startsWith(`${to}/`)) ? 'active' : ''}>
            {label}
            {label === 'Favourites' && favoriteCount > 0 && ` (${favoriteCount})`}
          </Link>
        ))}
      </div>

      <div className="hi-nav-right">
        <GlobalSearch />
        <div className="hi-nav-avatar" />
      </div>
    </nav>
  );
}
