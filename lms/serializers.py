from .models import *
from rest_framework import serializers


class CategorySerialzier(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'


class CourseSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Course
        fields = '__all__'


class ResourseSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Resourse
        fields = '__all__'


class ReviewSerialzier(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = '__all__'