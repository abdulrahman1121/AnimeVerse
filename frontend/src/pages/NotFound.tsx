import { Link } from 'react-router'

export default function NotFound() {
  return (
    <div className="state-box">
      <h1 className="page-title">Page not found</h1>
      <p>That page doesn't exist.</p>
      <Link to="/" className="btn">
        Back to the home page
      </Link>
    </div>
  )
}
