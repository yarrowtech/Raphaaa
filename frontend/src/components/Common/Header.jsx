import React from 'react'
import Navbar from './Navbar'
import ThemeBar from '../Layout/ThemeBar'

const Header = ({ hideNavbarOnMobile = false }) => {
  return (
    <header className="">
      <div className={hideNavbarOnMobile ? "hidden lg:block" : ""}>
        <ThemeBar/>
        <Navbar/>
      </div>
    </header>
  )
}

export default Header
