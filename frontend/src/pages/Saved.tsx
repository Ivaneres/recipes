import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { RecipeCard } from '../components/hearth/RecipeCard';
import { Icon } from '../components/hearth/Icon';

export default function Saved() {
  const { isGuest } = useAuth();
  const { favorites, loading } = useFavorites();

  return (
    <div className="h-wrap h-page">
      <div className="h-page-head">
        <div>
          <span className="h-eyebrow">{isGuest ? 'Saved on this device' : 'Saved to your account'}</span>
          <h1>Recipes you&apos;ve saved.</h1>
          <p>
            {isGuest
              ? 'Tap the heart on any recipe card to keep it here. Sign in any time and these will move with you.'
              : 'Your favourites are synced to your account, ready on any device.'}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-grid">
          {[0, 1].map((i) => (
            <div key={i} className="h-skeleton" style={{ height: 280 }} />
          ))}
        </div>
      ) : favorites.length === 0 ? (
        <div className="h-empty">
          <strong>No favourites yet</strong>
          <p>Tap the heart on any recipe card and it will wait for you here.</p>
          <Link to="/recipes" className="h-btn h-btn-primary" style={{ marginTop: 18 }}>
            <Icon name="book" />
            Find something to cook
          </Link>
        </div>
      ) : (
        <div className="h-grid">
          {favorites.map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
      )}
    </div>
  );
}
