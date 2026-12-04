plugins { id("com.android.application") }

val runNo = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "com.nifurdi.wormocid"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.nifurdi.wormocid"
        minSdk = 24
        targetSdk = 34
        versionCode = runNo
        versionName = "1.$runNo"
    }
    signingConfigs {
        create("release") {
            storeFile = file("wormocid.jks")
            storePassword = System.getenv("WORMOCID_STORE_PASS") ?: "wormocid-igra"
            keyAlias = "wormocid"
            keyPassword = System.getenv("WORMOCID_KEY_PASS") ?: "wormocid-igra"
        }
    }
    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
