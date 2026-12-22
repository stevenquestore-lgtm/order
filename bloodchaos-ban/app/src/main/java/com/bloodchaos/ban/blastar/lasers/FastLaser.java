package com.bloodchaos.ban.blastar.lasers;

import android.graphics.Bitmap;

import com.bloodchaos.ban.blastar.spaceships.Ship;
import com.bloodchaos.ban.blastar.spaceships.ShipType;

/**
 * Created by Dylan on 7/19/2017.
 */

public class FastLaser extends ShipLaser {


    public FastLaser(Ship ship, Bitmap laserBitmap, float x, float y){
        setEnemyLaser(true);
        setShip(ship);
        this.setBmp(laserBitmap);

        this.setX(x);
        this.setY(y);

        this.setDx(0);
        this.setDy(10);
    }
}
