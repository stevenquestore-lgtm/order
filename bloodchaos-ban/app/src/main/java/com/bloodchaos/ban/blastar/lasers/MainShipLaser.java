package com.bloodchaos.ban.blastar.lasers;

import android.graphics.Bitmap;

import com.bloodchaos.ban.blastar.spaceships.Ship;
import com.bloodchaos.ban.blastar.spaceships.ShipType;

/**
 * Created by Dylan on 7/16/2017.
 */

public class MainShipLaser extends ShipLaser {

    private static final boolean isMainShipLaser = true;

    //simple yet effective
    public MainShipLaser(Ship ship, Bitmap laserBitmap, float x, float y){

        setShip(ship);
        setEnemyLaser(false);
        setBmp(laserBitmap);

        this.setX(x);
        this.setY(y);
        this.setDx(0);
        this.setDy(-25f);

    }

    public static boolean isMainShipLaser() {
        return isMainShipLaser;
    }

}
